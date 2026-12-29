/** The timeline model and its edits. Pure functions: every edit returns a new list of clips. */

export type Source = {
  id: string
  kind: 'video' | 'audio' | 'image'
  name: string
  /** Infinity for a photo. */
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
  /** 0 is the bottom picture layer and higher layers cover it. Sound sits below, on -1 and down. */
  track: number
  start: number
  duration: number
  /** Seconds. */
  fadeIn: number
  fadeOut: number
}

/** Offset from the centre of the picture, as a fraction of its width and height. */
type Position = { x: number; y: number }

type Framing = Position & {
  fit: 'fit' | 'fill'
  scale: number
  /** Quarter turns clockwise. */
  turns: number
  flipped: boolean
  /** Seconds it takes to blend into the clip that follows. See `withBlends`. */
  blend: number
}

type Footage = {
  sourceId: string
  /** Seconds into the source where the clip begins. */
  offset: number
  speed: number
  volume: number
  muted: boolean
}

export type VideoClip = Placement & Framing & Footage & { kind: 'video' }
export type AudioClip = Placement &
  Footage & {
    kind: 'audio'
    /** Quieter while something else can be heard. */
    duck: boolean
  }
export type ImageClip = Placement & Framing & { kind: 'image'; sourceId: string }
export type TextClip = Placement &
  Position & {
    kind: 'text'
    text: string
    /** Fraction of the picture's shorter side. */
    size: number
    color: string
    plate: boolean
  }

/** Clips that run through a file, and so have a speed and a volume. */
export type PlayedClip = VideoClip | AudioClip
/** Clips made of a rectangle of pixels. */
export type PixelClip = VideoClip | ImageClip
export type PictureClip = PixelClip | TextClip
export type Clip = PictureClip | AudioClip

export const isPlayed = (clip: Clip): clip is PlayedClip => clip.kind === 'video' || clip.kind === 'audio'
export const isPixels = (clip: Clip): clip is PixelClip => clip.kind === 'video' || clip.kind === 'image'
export const isPicture = (clip: Clip): clip is PictureClip => clip.kind !== 'audio'

export const NO_FADE = { fadeIn: 0, fadeOut: 0 }
export const PLAIN_FRAMING = { fit: 'fit', scale: 1, x: 0, y: 0, turns: 0, flipped: false, blend: 0 } as const
export const PLAIN_FOOTAGE = { offset: 0, speed: 1, volume: 1, muted: false }

export const MIN_DURATION = 0.1
const EPSILON = 1e-6

export const endOf = (clip: Clip) => clip.start + clip.duration

export const totalDuration = (clips: Clip[]) => Math.max(0, ...clips.map(endOf))

/** At the very end no clip is active, so the last frame stays in view instead. */
export const visibleTime = (clips: Clip[], time: number) => Math.max(0, Math.min(time, totalDuration(clips) - 0.001))

/** How many layers there are for pictures, and for sound below them. */
export const trackCount = (clips: Clip[]) => Math.max(0, ...clips.map((c) => c.track + 1))
export const soundTrackCount = (clips: Clip[]) => Math.max(0, ...clips.map((c) => -c.track))

/** How visible, or loud, a clip's fades leave it at a moment: 0 to 1. */
export function fadeLevel(clip: Clip, time: number): number {
  const rising = clip.fadeIn > 0 ? (time - clip.start) / clip.fadeIn : 1
  const falling = clip.fadeOut > 0 ? (endOf(clip) - time) / clip.fadeOut : 1
  return Math.max(0, Math.min(1, rising, falling))
}

export const isActive = (clip: Clip, time: number) => time >= clip.start && time < endOf(clip)

const onTrack = (clips: Clip[], track: number, exceptId?: string) =>
  clips.filter((c) => c.track === track && c.id !== exceptId).sort((a, b) => a.start - b.start)

const isFree = (others: Clip[], start: number, duration: number) =>
  start >= -EPSILON &&
  others.every((c) => endOf(c) <= start + EPSILON || c.start >= start + duration - EPSILON)

const withStarts = (clips: Clip[], starts: Map<string, number>) =>
  clips.map((c) => (starts.has(c.id) ? { ...c, start: starts.get(c.id)! } : c))

/** The picture right after this one on its layer, with no space between. */
export function nextPicture(clips: Clip[], clip: Clip): PixelClip | undefined {
  return clips.filter(isPixels).find((c) => c.id !== clip.id && c.track === clip.track && Math.abs(c.start - endOf(clip)) < 1e-4)
}

export type Blend = { from: PixelClip; to: PixelClip; duration: number }

export function findBlends(clips: Clip[]): Blend[] {
  return clips.filter(isPixels).flatMap((from) => {
    const to = from.blend > 0 && nextPicture(clips, from)
    return to ? [{ from, to, duration: Math.min(from.blend, to.duration) }] : []
  })
}

const blended = new WeakMap<Clip[], Clip[]>()

/**
 * The clips as they are played. A clip that blends into the next keeps running
 * under it, fading out while the next fades in, so nothing moves on the timeline.
 * Past the end of its footage it holds the last frame.
 */
export function withBlends(clips: Clip[]): Clip[] {
  let result = blended.get(clips)
  if (!result) {
    const blends = findBlends(clips)
    result = !blends.length ? clips : clips.map((c) => {
      const out = blends.find((b) => b.from.id === c.id)?.duration
      const into = blends.find((b) => b.to.id === c.id)?.duration
      return { ...c, duration: c.duration + (out ?? 0), fadeOut: out ?? c.fadeOut, fadeIn: into ?? c.fadeIn }
    })
    blended.set(clips, result)
  }
  return result
}

/** Change a fade. A cut either blends or fades, so setting one clears the other. */
export function setFade(clips: Clip[], id: string, kind: 'fadeIn' | 'fadeOut' | 'blend', seconds: number): Clip[] {
  const clip = clips.find((c) => c.id === id)
  if (!clip) return clips
  const next = kind === 'blend' ? nextPicture(clips, clip) : undefined
  return clips.map((c) => {
    if (c.id === id) return { ...c, ...(kind !== 'fadeIn' && { fadeOut: 0, ...(isPixels(c) && { blend: 0 }) }), [kind]: seconds }
    if (c.id === next?.id && seconds > 0) return { ...c, fadeIn: 0 }
    if (kind === 'fadeIn' && seconds > 0 && isPixels(c) && nextPicture(clips, c)?.id === id) return { ...c, blend: 0 }
    return c
  })
}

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
  const pictures = used.filter((track) => track >= 0)
  const sounds = used.filter((track) => track < 0).reverse()
  return clips.map((c) => ({
    ...c,
    track: c.track >= 0 ? pictures.indexOf(c.track) : -1 - sounds.indexOf(c.track),
  }))
}

/**
 * After clips on the bottom layer moved, bring along what was placed over them:
 * titles and overlays that start during a clip, and sound separated from it.
 */
function carryAlong(before: Clip[], after: Clip[], exceptId?: string): Clip[] {
  const bottom = onTrack(before, 0)
  const now = new Map(after.map((c) => [c.id, c]))
  const touched = new Set<number>()
  const carried = after.map((c) => {
    if (c.track === 0 || c.id === exceptId) return c
    const under = bottom.find((b) => isActive(b, c.start))
    if (!under || now.get(under.id)?.track !== 0) return c
    const separated = c.kind === 'audio' && under.kind === 'video' && c.sourceId === under.sourceId
    if (c.kind === 'audio' && !separated) return c
    const shift = now.get(under.id)!.start - under.start
    if (Math.abs(shift) < EPSILON) return c
    touched.add(c.track)
    return { ...c, start: Math.max(0, c.start + shift) }
  })
  const starts = new Map<string, number>()
  for (const track of touched) for (const [id, start] of pushRight(onTrack(carried, track), 0)) starts.set(id, start)
  return withStarts(carried, starts)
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
    return carryAlong(clips, clips.map((c) => (c.id === id ? { ...c, track, start: wanted } : c)), id)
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
  return carryAlong(clips, withStarts(clips, starts).map((c) => (c.id === id ? { ...c, track } : c)), id)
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
    if (isPlayed(clip)) earliest = Math.max(earliest, clip.start - clip.offset / clip.speed)
    const start = Math.min(Math.max(time, earliest), end - MIN_DURATION)
    return clips.map((c) => {
      if (c.id !== id) return c
      const trimmed = { ...c, start, duration: end - start }
      if (isPlayed(trimmed)) trimmed.offset = Math.max(0, trimmed.offset + (start - clip.start) * trimmed.speed)
      return trimmed
    })
  }

  let latest = others.find((c) => c.start >= end - EPSILON)?.start ?? Infinity
  if (isPlayed(clip)) latest = Math.min(latest, clip.start + (sourceDuration - clip.offset) / clip.speed)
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
    const left = { ...c, duration: time - c.start, fadeOut: 0, ...(isPixels(c) && { blend: 0 }) }
    const right = { ...c, id: newId, start: time, duration: endOf(c) - time, fadeIn: 0 }
    if (isPlayed(right)) right.offset += left.duration * right.speed
    return [left, right]
  })
}

/** Change speed. The clip gets shorter or longer and the rest of its layer follows. */
export function setSpeed(clips: Clip[], id: string, speed: number): Clip[] {
  const clip = clips.find((c) => c.id === id)
  if (!clip || !isPlayed(clip)) return clips
  const duration = (clip.duration * clip.speed) / speed
  const shift = duration - clip.duration
  const changed = clips.map((c) => {
    if (c.id === id) return { ...clip, speed, duration }
    const follows = c.track === clip.track && c.start >= endOf(clip) - EPSILON
    return follows ? { ...c, start: c.start + shift } : c
  })
  return carryAlong(clips, changed)
}

export function duplicateClip(clips: Clip[], id: string, newId: string): Clip[] {
  const clip = clips.find((c) => c.id === id)
  if (!clip) return clips
  const copy = { ...clip, id: newId, start: endOf(clip) }
  const later = onTrack(clips, clip.track, id).filter((c) => c.start >= endOf(clip) - EPSILON)
  // What came after the original now comes after the copy, and so does a blend into it.
  const moved = carryAlong(clips, withStarts(clips, pushRight(later, endOf(copy))))
  return [...moved.map((c) => (c.id === id && isPixels(c) ? { ...c, blend: 0 } : c)), copy]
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
  for (const track of new Set(clips.map((c) => c.track))) {
    for (const [id, start] of pushRight(onTrack(shifted, track), 0)) starts.set(id, start)
  }
  return withStarts(shifted, starts)
}

/** Delete a clip and pull what follows into its place. */
export function rippleDelete(clips: Clip[], id: string): Clip[] {
  const clip = clips.find((c) => c.id === id)
  if (!clip) return clips
  const rest = clips.filter((c) => c.id !== id)
  if (clip.track === 0) return closeGap(rest, { start: clip.start, end: endOf(clip) })
  return rest.map((c) =>
    c.track === clip.track && c.start >= endOf(clip) - EPSILON ? { ...c, start: c.start - clip.duration } : c,
  )
}

/** The nearest layer with room at this time: upwards from `from` for pictures, downwards for sound. */
export function freeTrack(clips: Clip[], start: number, duration: number, from: number): number {
  let track = from
  while (!isFree(onTrack(clips, track), start, duration)) track += from < 0 ? -1 : 1
  return track
}

/** Move a video's sound to a clip of its own, below. */
export function separateSound(clips: Clip[], id: string, newId: string): Clip[] {
  const clip = clips.find((c) => c.id === id)
  if (clip?.kind !== 'video') return clips
  const { sourceId, offset, speed, volume, start, duration, fadeIn, fadeOut } = clip
  const track = freeTrack(clips, start, duration, -1)
  return [
    ...clips.map((c) => (c.id === id ? { ...clip, muted: true } : c)),
    { id: newId, kind: 'audio', duck: false, sourceId, offset, speed, volume, muted: false, start, duration, fadeIn, fadeOut, track },
  ]
}
