import { describe, expect, it } from 'vitest'
import { duckCurve, LEVELS, levelAt } from './ducking'
import { NO_FADE, PLAIN_FOOTAGE, type AudioClip } from './timeline'

const sound = (id: string, start: number, duration: number, extra: Partial<AudioClip> = {}): AudioClip => ({
  id, kind: 'audio', sourceId: id, track: -1, start, duration, duck: false, ...PLAIN_FOOTAGE, ...NO_FADE, ...extra,
})
/** Talking from 1 to 2 seconds in, over faint noise. */
const talk = Float32Array.from({ length: 4 * LEVELS }, (_, i) => (i >= LEVELS && i < 2 * LEVELS ? 0.5 : 0.03))
const levelsOf = (id: string) => (id === 'voice' ? talk : new Float32Array(20 * LEVELS).fill(0.8))
const music = sound('music', 0, 20, { duck: true })

describe('duckCurve', () => {
  it('lowers music while someone talks and brings it back after', () => {
    const curve = duckCurve([music, sound('voice', 5, 4)], levelsOf)!
    expect(levelAt(curve, 5)).toBe(1)
    expect(levelAt(curve, 6.05)).toBeCloseTo(0.25)
    expect(levelAt(curve, 7.4)).toBeCloseTo(0.25)
    expect(levelAt(curve, 9)).toBe(1)
  })
  it('follows the clip’s offset and speed', () => {
    const curve = duckCurve([music, sound('voice', 5, 1, { offset: 1, speed: 2 })], levelsOf)!
    expect(levelAt(curve, 5.2)).toBeCloseTo(0.25)
    expect(levelAt(curve, 8)).toBe(1)
  })
  it('ignores muted sound and other lowered music', () => {
    const quiet = duckCurve([music, { ...music, id: 'other' }, sound('voice', 5, 4, { muted: true })], levelsOf)!
    expect(quiet.every((level) => level === 1)).toBe(true)
  })
  it('does nothing unless asked', () => {
    expect(duckCurve([sound('music', 0, 20), sound('voice', 5, 4)], levelsOf)).toBeNull()
  })
})
