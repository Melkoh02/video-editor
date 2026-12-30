import { describe, expect, it } from 'vitest'
import { settleIn } from '../editor/motion'
import { NO_FADE, type TextClip } from '../editor/timeline'
import { cutFrom } from './slide'

describe('motion', () => {
  it('starts at nothing and ends exactly at its goal', () => {
    expect(settleIn(0)).toBeCloseTo(0)
    expect(settleIn(1)).toBe(1)
  })
})

describe('cutFrom', () => {
  const clip = (id: string, track: number, start: number, duration: number): TextClip => ({
    id, kind: 'text', text: id, track, start, duration, x: 0, y: 0, size: 0.1, color: '#fff', plate: false, ...NO_FADE,
  })
  const before = [clip('a', 0, 0, 4), clip('b', 0, 4, 6), clip('title', 1, 0, 10)]
  it('finds the clip a new half came from', () => expect(cutFrom(before, clip('new', 0, 7, 3))).toBe('b'))
  it('leaves clips that are simply new alone', () => {
    expect(cutFrom(before, clip('new', 0, 10, 3))).toBeUndefined()
    expect(cutFrom(before, clip('new', 2, 7, 3))).toBeUndefined()
  })
})
