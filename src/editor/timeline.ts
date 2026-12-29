/** The timeline model and its edits. Pure functions: every edit returns a new list of clips. */

export type Source = {
  id: string
  name: string
  duration: number
  width: number
  height: number
  fps: number
  hasSound: boolean
  /** Every piece cut from this file wears this colour on the timeline. */
  color: string
}

type Placement = {
  id: string
  /** 0 is the bottom layer. Higher layers cover lower ones. */
  track: number
  start: number
  duration: number
  /** Offset from the centre of the picture, as a fraction of its width and height. */
  x: number
  y: number
}

export type VideoClip = Placement & {
  kind: 'video'
  sourceId: string
  /** Seconds into the source where the clip begins. */
  offset: number
  speed: number
  volume: number
  muted: boolean
  fit: 'fit' | 'fill'
  scale: number
}

export type TextClip = Placement & {
  kind: 'text'
  text: string
  /** Fraction of the picture's shorter side. */
  size: number
  color: string
  plate: boolean
}

export type Clip = VideoClip | TextClip

export const MIN_DURATION = 0.1
const EPSILON = 1e-6

export const endOf = (clip: Clip) => clip.start + clip.duration

export const totalDuration = (clips: Clip[]) => Math.max(0, ...clips.map(endOf))

/** At the very end no clip is active, so the last frame stays in view instead. */
export const visibleTime = (clips: Clip[], time: number) => Math.max(0, Math.min(time, totalDuration(clips) - 0.001))

export const trackCount = (clips: Clip[]) => Math.max(0, ...clips.map((c) => c.track + 1))

export const isActive = (clip: Clip, time: number) => time >= clip.start && time < endOf(clip)

const onTrack = (clips: Clip[], track: number, exceptId?: string) =>
  clips.filter((c) => c.track === track && c.id !== exceptId).sort((a, b) => a.start - b.start)

const isFree = (others: Clip[], start: number, duration: number) =>
  start >= -EPSILON &&
  others.every((c) => endOf(c) <= start + EPSILON || c.start >= start + duration - EPSILON)

const withStarts = (clips: Clip[], starts: Map<string, number>) =>
  clips.map((c) => (starts.has(c.id) ? { ...c, start: starts.get(c.id)! } : c))

/** Push clips right, only as far as needed, so nothing overlaps from `from` onwards. */
function pushRight(ordered: Clip[], from: number): Map<string, number> {
  const starts = new Map<string, number>()
  let cursor = from
  for (const clip of ordered) {
    const start = Math.max(clip.start, cursor)
    starts.set(clip.id, start)
    cursor = start + clip.duration
  }
  return starts
}

/** Remove layers that no longer hold anything. */
export function dropEmptyTracks(clips: Clip[]): Clip[] {
  const used = [...new Set(clips.map((c) => c.track))].sort((a, b) => a - b)
  return clips.map((c) => ({ ...c, track: used.indexOf(c.track) }))
}

/**
 * Move a clip. It lands where it was dropped if there is room. Otherwise it is
 * inserted at the cut nearest the pointer and later clips make room for it.
 */
export function moveClip(
  clips: Clip[],
  id: string,
  track: number,
  start: number,
  pointerTime: number,
): Clip[] {
  const clip = clips.find((c) => c.id === id)
  if (!clip) return clips
  const others = onTrack(clips, track, id)
  const sameTrack = clip.track === track
  const wanted = Math.max(0, start)
  const rowEnd = totalDuration(others)
  const joinsRowEnd = sameTrack && others.length > 0 && Math.abs(wanted - rowEnd) < EPSILON

  if (isFree(others, wanted, clip.duration) && !joinsRowEnd) {
    return clips.map((c) => (c.id === id ? { ...c, track, start: wanted } : c))
  }

  const index = joinsRowEnd
    ? others.length
    : others.filter((c) => c.start + c.duration / 2 < pointerTime).length
  // Reordering within a layer closes the hole the clip leaves behind.
  const closed = sameTrack
    ? others.map((c) => (c.start >= endOf(clip) - EPSILON ? { ...c, start: c.start - clip.duration } : c))
    : others
  const previous = closed[index - 1]
  const next = closed[index]
  const earliest = previous ? endOf(previous) : 0
  const landed = next ? Math.max(earliest, Math.min(wanted, next.start)) : earliest
  const starts = new Map(closed.map((c) => [c.id, c.start]))
  for (const [key, value] of pushRight(closed.slice(index), landed + clip.duration)) starts.set(key, value)
  starts.set(id, landed)
  return withStarts(clips, starts).map((c) => (c.id === id ? { ...c, track } : c))
}

/** Drag one edge of a clip, stopping at its neighbours and at the ends of its footage. */
export function trimClip(
  clips: Clip[],
  id: string,
  edge: 'start' | 'end',
  time: number,
  sourceDuration = Infinity,
): Clip[] {
  const clip = clips.find((c) => c.id === id)
  if (!clip) return clips
  const others = onTrack(clips, clip.track, id)
  const end = endOf(clip)

  if (edge === 'start') {
    const before = others.filter((c) => endOf(c) <= clip.start + EPSILON)
    let earliest = totalDuration(before)
    if (clip.kind === 'video') earliest = Math.max(earliest, clip.start - clip.offset / clip.speed)
    const start = Math.min(Math.max(time, earliest), end - MIN_DURATION)
    return clips.map((c) => {
      if (c.id !== id) return c
      const trimmed = { ...c, start, duration: end - start }
      if (trimmed.kind === 'video') trimmed.offset = Math.max(0, trimmed.offset + (start - clip.start) * trimmed.speed)
      return trimmed
    })
  }

  let latest = others.find((c) => c.start >= end - EPSILON)?.start ?? Infinity
  if (clip.kind === 'video') latest = Math.min(latest, clip.start + (sourceDuration - clip.offset) / clip.speed)
  const newEnd = Math.max(Math.min(time, latest), clip.start + MIN_DURATION)
  return clips.map((c) => (c.id === id ? { ...c, duration: newEnd - c.start } : c))
}

/** The clip a split would cut: the selected one, or else the top video at the playhead. */
export function splitTarget(clips: Clip[], selectedId: string | null, time: number): Clip | undefined {
  const cuttable = clips.filter((c) => time - c.start >= MIN_DURATION && endOf(c) - time >= MIN_DURATION)
  return (
    cuttable.find((c) => c.id === selectedId) ??
    cuttable.filter((c) => c.kind === 'video').sort((a, b) => b.track - a.track)[0]
  )
}

export function splitClip(clips: Clip[], id: string, time: number, newId: string): Clip[] {
  return clips.flatMap((c) => {
    if (c.id !== id) return [c]
    const left = { ...c, duration: time - c.start }
    const right = { ...c, id: newId, start: time, duration: endOf(c) - time }
    if (right.kind === 'video') right.offset += left.duration * right.speed
    return [left, right]
  })
}

/** Change speed. The clip gets shorter or longer and the rest of its layer follows. */
export function setSpeed(clips: Clip[], id: string, speed: number): Clip[] {
  const clip = clips.find((c) => c.id === id)
  if (clip?.kind !== 'video') return clips
  const duration = (clip.duration * clip.speed) / speed
  const shift = duration - clip.duration
  return clips.map((c) => {
    if (c.id === id) return { ...clip, speed, duration }
    const follows = c.track === clip.track && c.start >= endOf(clip) - EPSILON
    return follows ? { ...c, start: c.start + shift } : c
  })
}

export function duplicateClip(clips: Clip[], id: string, newId: string): Clip[] {
  const clip = clips.find((c) => c.id === id)
  if (!clip) return clips
  const copy = { ...clip, id: newId, start: endOf(clip) }
  const later = onTrack(clips, clip.track, id).filter((c) => c.start >= endOf(clip) - EPSILON)
  return [...withStarts(clips, pushRight(later, endOf(copy))), copy]
}

export type Gap = { start: number; end: number }

/** Empty stretches between clips on the bottom layer, where the picture would go black. */
export function findGaps(clips: Clip[]): Gap[] {
  const gaps: Gap[] = []
  let cursor = 0
  for (const clip of onTrack(clips, 0)) {
    if (clip.start - cursor > 0.01) gaps.push({ start: cursor, end: clip.start })
    cursor = endOf(clip)
  }
  return gaps
}

/** Close a gap. Every layer after it moves too, so titles stay over their footage. */
export function closeGap(clips: Clip[], gap: Gap): Clip[] {
  const shifted = clips.map((c) =>
    c.start >= gap.end - EPSILON ? { ...c, start: c.start - (gap.end - gap.start) } : c,
  )
  const starts = new Map<string, number>()
  for (let track = 0; track < trackCount(clips); track++) {
    for (const [id, start] of pushRight(onTrack(shifted, track), 0)) starts.set(id, start)
  }
  return withStarts(shifted, starts)
}

/** The lowest layer with room for a clip at this time, starting from `from`. */
export function freeTrack(clips: Clip[], start: number, duration: number, from: number): number {
  let track = from
  while (!isFree(onTrack(clips, track), start, duration)) track++
  return track
}
