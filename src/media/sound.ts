/** Turns decoded audio into one continuous 48 kHz stereo stream, at any speed, without changing its pitch. */

export const RATE = 48000
export type Stereo = [Float32Array, Float32Array]

export type Chunk = { time: number; rate: number; channels: Float32Array[] }

const BLOCK = RATE / 4

const silence = (length: number): Stereo => [new Float32Array(length), new Float32Array(length)]

/** A queue of samples addressed by absolute position. Anything outside it reads as silence. */
class Tape {
  start: number
  end: number
  private data = silence(1 << 16)

  constructor(start: number) {
    this.start = start
    this.end = start
  }

  append(channels: ArrayLike<number>[], from = 0, length = channels[0].length - from) {
    const used = this.end - this.start
    if (used + length > this.data[0].length) {
      const grown = silence(Math.max(this.data[0].length * 2, used + length))
      grown.forEach((channel, c) => channel.set(this.data[c].subarray(0, used)))
      this.data = grown
    }
    this.data.forEach((channel, c) => {
      const input = channels[Math.min(c, channels.length - 1)]
      for (let i = 0; i < length; i++) channel[used + i] = input[from + i]
    })
    this.end += length
  }

  skip(length: number) {
    if (length > 0) this.append(silence(length))
  }

  /** Drop everything before `position`. */
  forget(position: number) {
    const drop = Math.min(position, this.end) - this.start
    if (drop <= 0) return
    const used = this.end - this.start
    for (const channel of this.data) channel.copyWithin(0, drop, used)
    this.start += drop
  }

  read(channel: number, position: number) {
    return position < this.start || position >= this.end ? 0 : this.data[channel][position - this.start]
  }
}

/** Resample to 48 kHz, starting exactly at `from` and filling anything missing with silence. */
export async function* resample(chunks: AsyncIterable<Chunk>, from: number, to: number): AsyncGenerator<Stereo> {
  const total = Math.round((to - from) * RATE)
  const iterator = chunks[Symbol.asyncIterator]()
  let tape: Tape | null = null
  let ratio = 1
  let origin = 0
  let finished = false

  try {
    for (let done = 0; done < total; done += BLOCK) {
      const length = Math.min(BLOCK, total - done)
      while (!finished && (!tape || tape.end < origin + (done + length) * ratio + 3)) {
        const next = await iterator.next()
        if (next.done) {
          finished = true
          break
        }
        const { time, rate, channels } = next.value
        const position = Math.round(time * rate)
        if (!tape) {
          tape = new Tape(position)
          ratio = rate / RATE
          origin = from * rate
        }
        const gap = position - tape.end
        // Timestamps are rounded in the file: treat tiny gaps and overlaps as continuous.
        if (Math.abs(gap) <= rate * 0.003) tape.append(channels)
        else if (gap > 0) {
          tape.skip(Math.min(gap, Math.ceil(to * rate) - tape.end))
          tape.append(channels)
        } else if (-gap < channels[0].length) tape.append(channels, -gap)
      }
      const block = silence(length)
      if (tape) {
        for (let c = 0; c < 2; c++) {
          for (let i = 0; i < length; i++) {
            const position = origin + (done + i) * ratio
            const index = Math.floor(position)
            const f = position - index
            const b = tape.read(c, index)
            if (f < 1e-6) {
              block[c][i] = b
              continue
            }
            const a = tape.read(c, index - 1)
            const d = tape.read(c, index + 1)
            const e = tape.read(c, index + 2)
            block[c][i] = b + 0.5 * f * (d - a + f * (2 * a - 5 * b + 4 * d - e + f * (3 * (b - d) + e - a)))
          }
        }
        tape.forget(Math.floor(origin + (done + length) * ratio) - 2)
      }
      yield block
    }
  } finally {
    await iterator.return?.()
  }
}

const WINDOW = 1920
const HOP = WINDOW / 2
const SEARCH = 480
const FADE_IN = Float32Array.from({ length: HOP }, (_, i) => 0.5 - 0.5 * Math.cos((Math.PI * (i + 0.5)) / HOP))

/** How well the sound at `candidate` continues the sound at `wanted`. */
function likeness(tape: Tape, wanted: number, candidate: number) {
  let product = 0
  let energy = 1e-9
  for (let i = 0; i < HOP; i += 4) {
    const x = tape.read(0, candidate + i) + tape.read(1, candidate + i)
    product += x * (tape.read(0, wanted + i) + tape.read(1, wanted + i))
    energy += x * x
  }
  return product / Math.sqrt(energy)
}

/**
 * Change speed but not pitch (WSOLA): overlap short slices of the sound, each
 * taken where it best continues the one before.
 */
export async function* stretch(blocks: AsyncIterable<Stereo>, speed: number, length: number): AsyncGenerator<Stereo> {
  const iterator = blocks[Symbol.asyncIterator]()
  const tape = new Tape(0)
  let finished = false
  let position = 0
  let out = silence(BLOCK)
  let filled = 0
  let emitted = 0

  try {
    for (let hop = 0; emitted < length; hop++) {
      const target = Math.round(hop * HOP * speed)
      const following = position + HOP
      while (!finished && tape.end < Math.max(target, following) + SEARCH + WINDOW) {
        const next = await iterator.next()
        if (next.done) finished = true
        else tape.append(next.value)
      }
      let chosen = target
      if (hop > 0) {
        let best = -Infinity
        const consider = (candidate: number) => {
          const score = likeness(tape, following, candidate)
          if (score > best) {
            best = score
            chosen = candidate
          }
        }
        for (let shift = -SEARCH; shift <= SEARCH; shift += 6) consider(target + shift)
        const coarse = chosen
        for (let shift = -5; shift <= 5; shift++) consider(coarse + shift)
      }
      for (let i = 0; i < HOP && emitted < length; i++) {
        const fade = hop === 0 ? 1 : FADE_IN[i]
        for (let c = 0; c < 2; c++) {
          out[c][filled] = tape.read(c, chosen + i) * fade + tape.read(c, following + i) * (1 - fade)
        }
        filled++
        emitted++
        if (filled === BLOCK || emitted === length) {
          yield [out[0].subarray(0, filled), out[1].subarray(0, filled)]
          out = silence(BLOCK)
          filled = 0
        }
      }
      position = chosen
      tape.forget(Math.min(position + HOP, Math.round((hop + 1) * HOP * speed) - SEARCH))
    }
  } finally {
    await iterator.return?.(undefined)
  }
}
