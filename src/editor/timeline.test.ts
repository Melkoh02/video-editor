import { describe, expect, it } from 'vitest'
import {
  closeGap,
  dropEmptyTracks,
  duplicateClip,
  fadeLevel,
  findBlends,
  findGaps,
  freeTrack,
  moveClip,
  rippleDelete,
  separateSound,
  setFade,
  setSpeed,
  splitClip,
  splitTarget,
  trimClip,
  visibleTime,
  withBlends,
  type AudioClip,
  type Clip,
  type VideoClip,
} from './timeline'

const video = (id: string, start: number, duration: number, extra: Partial<VideoClip> = {}): VideoClip => ({
  id, kind: 'video', sourceId: 's', track: 0, start, duration, offset: 0, speed: 1,
  volume: 1, muted: false, fit: 'fit', scale: 1, x: 0, y: 0, turns: 0, flipped: false, blend: 0, fadeIn: 0, fadeOut: 0, ...extra,
})
const audio = (id: string, start: number, duration: number, sourceId = 'music'): AudioClip => ({
  id, kind: 'audio', duck: false, sourceId, track: -1, start, duration, offset: 0, speed: 1, volume: 1, muted: false, fadeIn: 0, fadeOut: 0,
})
const layout = (clips: Clip[]) =>
  Object.fromEntries(clips.map((c) => [c.id, [c.track, c.start, c.duration]]))

const row = [video('a', 0, 4), video('b', 4, 2), video('c', 6, 4)]

describe('moveClip', () => {
  it('lands where it is dropped when there is room', () => {
    expect(layout(moveClip(row, 'b', 1, 1, 2)).b).toEqual([1, 1, 2])
  })
  it('stays put when nudged against its neighbours', () => {
    expect(layout(moveClip(row, 'b', 0, 4.3, 5))).toEqual(layout(row))
  })
  it('reorders within a layer without leaving a hole', () => {
    expect(layout(moveClip(row, 'c', 0, 0.5, 1))).toEqual({ c: [0, 0, 4], a: [0, 4, 4], b: [0, 8, 2] })
    expect(layout(moveClip(row, 'a', 0, 10, 12))).toEqual({ b: [0, 0, 2], c: [0, 2, 4], a: [0, 6, 4] })
  })
  it('makes room when inserted from another layer', () => {
    const clips = [...row, video('d', 0, 3, { track: 1 })]
    expect(layout(moveClip(clips, 'd', 0, 4, 4.5))).toEqual({
      a: [0, 0, 4], d: [0, 4, 3], b: [0, 7, 2], c: [0, 9, 4],
    })
  })
})

describe('blends', () => {
  const blending = setFade(row, 'a', 'blend', 1)
  it('keeps a clip running under the next one, without moving anything', () => {
    const played = withBlends(blending)
    expect(layout(blending)).toEqual(layout(row))
    expect(layout(played)).toEqual({ a: [0, 0, 5], b: [0, 4, 2], c: [0, 6, 4] })
    const [a, b] = played
    for (const time of [4, 4.25, 4.9]) expect(fadeLevel(a, time) + fadeLevel(b, time)).toBeCloseTo(1)
    expect(fadeLevel(b, 5.5)).toBe(1)
  })
  it('is no longer than the next clip, and waits while there is none', () => {
    expect(findBlends(setFade(row, 'a', 'blend', 3))[0].duration).toBe(2)
    expect(findBlends(moveClip(blending, 'a', 1, 0, 0))).toEqual([])
    expect(withBlends(row)).toBe(row)
  })
  it('takes the place of the fades at the same cut, and the other way round', () => {
    const faded = setFade(setFade(row, 'a', 'fadeOut', 1), 'b', 'fadeIn', 1)
    expect(setFade(faded, 'a', 'blend', 1)).toMatchObject([{ fadeOut: 0, blend: 1 }, { fadeIn: 0 }, {}])
    expect(setFade(blending, 'a', 'fadeOut', 1)[0]).toMatchObject({ fadeOut: 1, blend: 0 })
    expect(setFade(blending, 'b', 'fadeIn', 1)[0]).toMatchObject({ blend: 0 })
  })
  it('stays at the cut it was made for after a split or a copy', () => {
    expect(splitClip(blending, 'a', 2, 'x').slice(0, 2)).toMatchObject([{ id: 'a', blend: 0 }, { id: 'x', blend: 1 }])
    const copied = findBlends(duplicateClip(blending, 'a', 'x'))
    expect(copied.map((b) => [b.from.id, b.to.id])).toEqual([['x', 'b']])
  })
})

describe('trimClip', () => {
  it('moves the source offset with the start edge, at the clip speed', () => {
    const [clip] = trimClip([video('a', 2, 4, { offset: 1, speed: 2 })], 'a', 'start', 3)
    expect(clip).toMatchObject({ start: 3, duration: 3, offset: 3 })
  })
  it('stops at the footage and at neighbours', () => {
    expect(trimClip([video('a', 5, 4, { offset: 1 })], 'a', 'start', 0)[0]).toMatchObject({ start: 4, offset: 0 })
    expect(trimClip([video('a', 0, 4)], 'a', 'end', 99, 6)[0].duration).toBe(6)
    expect(trimClip(row, 'a', 'end', 5, 60)[0].duration).toBe(4)
  })
})

describe('splitting', () => {
  it('keeps the footage continuous across the cut', () => {
    const [left, right] = splitClip([video('a', 0, 4, { offset: 1, speed: 2 })], 'a', 1.5, 'n')
    expect(left).toMatchObject({ start: 0, duration: 1.5, offset: 1 })
    expect(right).toMatchObject({ id: 'n', start: 1.5, duration: 2.5, offset: 4 })
  })
  it('prefers the selected clip, then the top video', () => {
    const clips = [video('a', 0, 4), video('b', 0, 4, { track: 1 })]
    expect(splitTarget(clips, 'a', 2)?.id).toBe('a')
    expect(splitTarget(clips, null, 2)?.id).toBe('b')
    expect(splitTarget(clips, null, 0)).toBeUndefined()
  })
})

it('changing speed carries the rest of the layer along', () => {
  expect(layout(setSpeed(row, 'a', 2))).toEqual({ a: [0, 0, 2], b: [0, 2, 2], c: [0, 4, 4] })
  expect(layout(setSpeed(row, 'b', 0.5))).toEqual({ a: [0, 0, 4], b: [0, 4, 4], c: [0, 8, 4] })
})

it('duplicating pushes later clips along', () => {
  expect(layout(duplicateClip(row, 'a', 'n'))).toEqual({
    a: [0, 0, 4], n: [0, 4, 4], b: [0, 8, 2], c: [0, 10, 4],
  })
})

it('closing a gap moves every layer after it', () => {
  const clips = [video('a', 0, 2), video('b', 5, 2), video('t', 5.5, 1, { track: 1 })]
  const [gap] = findGaps(clips)
  expect(gap).toEqual({ start: 2, end: 5 })
  expect(layout(closeGap(clips, gap))).toEqual({ a: [0, 0, 2], b: [0, 2, 2], t: [1, 2.5, 1] })
})

it('keeps the last frame in view at the end', () => {
  expect(visibleTime(row, 10)).toBeCloseTo(9.999)
  expect(visibleTime(row, 3)).toBe(3)
  expect(visibleTime([], 0)).toBe(0)
})

it('finds and tidies layers', () => {
  expect(freeTrack(row, 1, 2, 0)).toBe(1)
  expect(dropEmptyTracks([video('a', 0, 1), video('b', 0, 1, { track: 3 })])[1].track).toBe(1)
})

describe('what sits over a clip follows it', () => {
  const over = video('t', 6.5, 1, { track: 1 })
  it('when the clip is reordered, sped up or pushed', () => {
    const clips = [...row, over]
    expect(layout(moveClip(clips, 'c', 0, 0, 1)).t).toEqual([1, 0.5, 1])
    expect(layout(setSpeed(clips, 'a', 2)).t).toEqual([1, 4.5, 1])
    expect(layout(duplicateClip(clips, 'b', 'n')).t).toEqual([1, 8.5, 1])
  })
  it('but moving the overlay itself moves nothing else', () => {
    const clips = [...row, over]
    expect(layout(moveClip(clips, 't', 1, 1, 1.5))).toEqual({ ...layout(row), t: [1, 1, 1] })
  })
  it('and music stays put, while separated sound goes along', () => {
    const clips = [...row, audio('m', 6, 3), { ...audio('own', 6, 4, 's'), track: -2 }]
    const moved = layout(moveClip(clips, 'c', 0, 0, 1))
    expect(moved.m).toEqual([-1, 6, 3])
    expect(moved.own).toEqual([-2, 0, 4])
  })
})

it('ripple delete closes the space', () => {
  const clips = [...row, video('t', 6.5, 1, { track: 1 })]
  expect(layout(rippleDelete(clips, 'b'))).toEqual({ a: [0, 0, 4], c: [0, 4, 4], t: [1, 4.5, 1] })
})

it('separates sound into a free layer below', () => {
  const clips = separateSound([video('a', 1, 4, { offset: 2, speed: 2 }), audio('m', 0, 9)], 'a', 'n')
  expect(clips[0]).toMatchObject({ muted: true })
  expect(clips[2]).toMatchObject({ kind: 'audio', track: -2, start: 1, duration: 4, offset: 2, speed: 2, muted: false })
})

it('fades rise and fall, and a split keeps only the outer ones', () => {
  const clip = video('a', 2, 4, { fadeIn: 1, fadeOut: 2 })
  expect([2, 2.5, 3.5, 5, 6].map((t) => fadeLevel(clip, t))).toEqual([0, 0.5, 1, 0.5, 0])
  const [left, right] = splitClip([clip], 'a', 4, 'n')
  expect([left.fadeIn, left.fadeOut, right.fadeIn, right.fadeOut]).toEqual([1, 0, 0, 2])
})

it('tidies sound layers apart from picture layers', () => {
  const clips = dropEmptyTracks([video('a', 0, 1, { track: 2 }), { ...audio('m', 0, 1), track: -3 }])
  expect(clips.map((c) => c.track)).toEqual([0, -1])
})
