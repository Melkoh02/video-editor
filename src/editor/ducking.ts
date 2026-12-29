import { endOf, fadeLevel, isPlayed, totalDuration, withBlends, type Clip } from './timeline'

/** Turns music down while something else can be heard. */

/** Steps per second, the same as the loudness read from each file. */
export const LEVELS = 40
const LOWERED = 0.25
/** Start this early, so the first word isn't covered, and stay down between words. */
const LEAD = 0.25
const HOLD = 0.6
const FALL = 0.25
const RISE = 0.8
const AUDIBLE = 0.02

const isDucked = (clip: Clip) => clip.kind === 'audio' && clip.duck
export const hasDucking = (clips: Clip[]) => clips.some(isDucked)

/** What counts as sound rather than background noise, judged by the file's own loud parts. */
function thresholdOf(levels: Float32Array) {
  const loud = levels.toSorted()[Math.floor(levels.length * 0.95)] ?? 0
  return Math.max(AUDIBLE, loud * 0.2)
}

/** How loud lowered music is at each step of the timeline, or null if none is. */
export function duckCurve(timeline: Clip[], levelsOf: (sourceId: string) => Float32Array | undefined): Float32Array | null {
  if (!hasDucking(timeline)) return null
  const clips = withBlends(timeline)
  const steps = Math.ceil(totalDuration(clips) * LEVELS) + 1
  const heard = new Uint8Array(steps)
  for (const clip of clips) {
    if (!isPlayed(clip) || isDucked(clip) || clip.muted) continue
    const levels = levelsOf(clip.sourceId)
    if (!levels?.length) continue
    const threshold = thresholdOf(levels)
    for (let i = Math.ceil(clip.start * LEVELS); i < endOf(clip) * LEVELS; i++) {
      const time = i / LEVELS
      const level = levels[Math.floor((clip.offset + (time - clip.start) * clip.speed) * LEVELS)] ?? 0
      if (level < threshold || level * clip.volume * fadeLevel(clip, time) < AUDIBLE) continue
      heard.fill(1, Math.max(0, i - LEAD * LEVELS), Math.min(steps, i + HOLD * LEVELS))
    }
  }
  const curve = new Float32Array(steps)
  let level = heard[0] ? LOWERED : 1
  for (let i = 0; i < steps; i++) {
    const change = (1 - LOWERED) / LEVELS
    level = heard[i] ? Math.max(LOWERED, level - change / FALL) : Math.min(1, level + change / RISE)
    curve[i] = level
  }
  return curve
}

/** The level at a moment, between steps too, so it changes without clicks. */
export function levelAt(curve: Float32Array, time: number) {
  const position = Math.min(curve.length - 1, Math.max(0, time * LEVELS))
  const index = Math.floor(position)
  const next = Math.min(curve.length - 1, index + 1)
  return curve[index] + (curve[next] - curve[index]) * (position - index)
}
