import { expect, it } from 'vitest'
import { RATE, resample, stretch, type Chunk, type Stereo } from './sound'

const tone = (frequency: number, seconds: number) => Math.sin(2 * Math.PI * frequency * seconds) * 0.5

async function* packets(rate: number, seconds: number, skip: number[] = [], start = 0): AsyncGenerator<Chunk> {
  const size = 1024
  for (let n = 0; n * size < seconds * rate; n++) {
    if (skip.includes(n)) continue
    const time = start + (n * size) / rate
    yield { time, rate, channels: [Float32Array.from({ length: size }, (_, i) => tone(440, time + i / rate))] }
  }
}

async function collect(blocks: AsyncIterable<Stereo>) {
  const all: number[] = []
  for await (const [left] of blocks) all.push(...left)
  return all
}

const crossings = (samples: number[]) => samples.filter((s, i) => i > 0 && samples[i - 1] < 0 && s >= 0).length
const loudness = (samples: number[]) => Math.sqrt(samples.reduce((sum, s) => sum + s * s, 0) / samples.length)

it('resamples in time with the source, with no seams', async () => {
  const out = await collect(resample(packets(44100, 2), 0.5, 1.5))
  expect(out).toHaveLength(RATE)
  const worst = Math.max(...out.map((s, i) => Math.abs(s - tone(440, 0.5 + i / RATE))))
  expect(worst).toBeLessThan(0.002)
})

it('fills missing sound with silence and keeps later sound in time', async () => {
  const late = await collect(resample(packets(48000, 1, [], 0.5), 0, 1))
  expect(late.slice(0, 23900).every((s) => s === 0)).toBe(true)
  expect(late[30000]).toBeCloseTo(tone(440, 30000 / RATE), 3)
  const holed = await collect(resample(packets(48000, 1, [10, 11, 12, 13]), 0, 1.5))
  expect(holed).toHaveLength(RATE * 1.5)
  expect(holed[11000]).toBe(0)
  expect(holed[40000]).toBeCloseTo(tone(440, 40000 / RATE), 3)
})

it.each([0.25, 0.5, 1.5, 2, 4])('keeps pitch and level at %s× speed', async (speed) => {
  const seconds = 1
  const source = resample(packets(48000, seconds * speed + 0.2), 0, seconds * speed + 0.1)
  const out = await collect(stretch(source, speed, seconds * RATE))
  expect(out).toHaveLength(RATE)
  expect(Math.abs(crossings(out) - 440)).toBeLessThan(6)
  expect(loudness(out)).toBeCloseTo(0.5 / Math.SQRT2, 1)
})
