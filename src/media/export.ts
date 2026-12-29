import {
  AudioBufferSource, BufferTarget, CanvasSource, getFirstEncodableAudioCodec, getFirstEncodableVideoCodec, Mp4OutputFormat, Output,
} from 'mediabunny'
import { drawPicture, loadTextFont } from '../editor/picture'
import { endOf, isActive, isPlayed, totalDuration, visibleTime, withBlends, type Clip, type PlayedClip, type Source, type VideoClip } from '../editor/timeline'
import { hasDucking } from '../editor/ducking'
import { analysed, duckingOf } from './analysis'
import { clipSound, frameSink, mediaOf, sourceTime } from './library'
import { RATE, type Stereo } from './sound'

type Job = {
  clips: Clip[]
  sources: Record<string, Source>
  width: number
  height: number
  fps: number
  bitrate: number
  signal: AbortSignal
  onProgress: (fraction: number) => void
}

export class ExportProblem extends Error {}

const USUAL_RATES = [24, 25, 30, 50, 60]

/** The highest usual frame rate among the clips used, so nothing gets choppier. */
export function exportRate(clips: Clip[], sources: Record<string, Source>) {
  const rates = clips.flatMap((c) => (c.kind === 'video' ? [sources[c.sourceId].fps] : []))
  const highest = rates.length ? Math.max(...rates) : 30
  return USUAL_RATES.reduce((best, rate) => (Math.abs(rate - highest) < Math.abs(best - highest) ? rate : best))
}

/** Render the project to an MP4 in memory. */
export async function exportVideo(job: Job): Promise<Blob> {
  const { sources, width, height, fps, bitrate, signal, onProgress } = job
  const clips = withBlends(job.clips)
  const duration = totalDuration(clips)
  const total = Math.max(1, Math.round(duration * fps))
  const audible = clips.filter(isPlayed).filter((c) => !c.muted && c.volume > 0 && !!mediaOf(c.sourceId)?.audio)

  const videoCodec =
    'VideoEncoder' in window && (await getFirstEncodableVideoCodec(['avc', 'hevc', 'vp9', 'av1'], { width, height, bitrate, frameRate: fps }))
  if (!videoCodec) throw new ExportProblem('This device can’t export at this size. Try a smaller one.')
  const audioCodec = audible.length
    ? await getFirstEncodableAudioCodec(['aac', 'opus'], { numberOfChannels: 2, sampleRate: RATE, bitrate: 192_000 })
    : null
  if (audible.length && !audioCodec) throw new ExportProblem('This browser can’t export sound. Mute the clips, or use Chrome, Edge or Safari.')

  await loadTextFont()
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { alpha: false })!
  ctx.imageSmoothingQuality = 'high'

  const target = new BufferTarget()
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: false }), target })
  const picture = new CanvasSource(canvas, { codec: videoCodec, bitrate, keyFrameInterval: 2 })
  output.addVideoTrack(picture, { frameRate: fps })
  const sound = audioCodec ? new AudioBufferSource({ codec: audioCodec, bitrate: 192_000 }) : null
  if (sound) output.addAudioTrack(sound)

  const readers = new Map<string, ReturnType<typeof frameReader>>()
  if (hasDucking(clips)) await analysed()
  signal.throwIfAborted()
  const mixer = new Mixer(audible, duckingOf(job.clips))
  try {
    await output.start()
    for (let n = 0; n < total; n++) {
      signal.throwIfAborted()
      const time = n / fps
      if (sound && n % fps === 0) await sound.add(await mixer.second(n / fps, duration))

      const frames = new Map<string, CanvasImageSource>()
      for (const clip of clips) {
        if (clip.kind !== 'video' || !isActive(clip, time)) continue
        let reader = readers.get(clip.id)
        if (!reader) readers.set(clip.id, (reader = frameReader(clip, sources[clip.sourceId], n, total, fps)))
        const next = await reader.next()
        if (next.value) frames.set(clip.id, next.value.canvas)
      }
      drawPicture(ctx, clips, sources, time, { width, height }, (clip) => (clip.kind === 'image' ? mediaOf(clip.sourceId)?.image ?? undefined : frames.get(clip.id)))
      await picture.add(time, 1 / fps)
      onProgress((n + 1) / total)
    }
    await output.finalize()
  } catch (error) {
    if (output.state !== 'finalized') await output.cancel().catch(() => {})
    throw error
  } finally {
    await Promise.allSettled([...[...readers.values()].map((r) => r.return()), mixer.close()])
  }
  return new Blob([target.buffer!], { type: 'video/mp4' })
}

/** The picture at one moment, at full size, as a PNG. */
export async function exportFrame(timeline: Clip[], sources: Record<string, Source>, playhead: number, width: number, height: number): Promise<Blob> {
  const clips = withBlends(timeline)
  const time = visibleTime(clips, playhead)
  const frames = new Map<string, CanvasImageSource>()
  for (const clip of clips) {
    const media = clip.kind === 'video' && isActive(clip, time) && mediaOf(clip.sourceId)
    if (!media) continue
    const frame = await frameSink(media, sources[clip.sourceId], Infinity).getCanvas(media.origin + sourceTime(clip, time))
    if (frame) frames.set(clip.id, frame.canvas)
  }
  await loadTextFont()
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  drawPicture(canvas.getContext('2d')!, clips, sources, time, { width, height }, (clip) =>
    clip.kind === 'image' ? mediaOf(clip.sourceId)?.image ?? undefined : frames.get(clip.id),
  )
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('No picture'))), 'image/png'))
}

/** The clip's picture for each output frame it covers, decoded in one pass. */
function frameReader(clip: VideoClip, source: Source, first: number, total: number, fps: number) {
  const media = mediaOf(clip.sourceId)
  if (!media) throw new ExportProblem(`${source.name} is missing.`)
  const times: number[] = []
  for (let n = first; n < total && isActive(clip, n / fps); n++) {
    times.push(media.origin + Math.max(0, sourceTime(clip, n / fps)))
  }
  return frameSink(media, source, Infinity, 2).canvasesAtTimestamps(times)
}

type Voice = { clip: PlayedClip; blocks: AsyncIterator<Stereo>; block: Stereo | null; at: number }

/** Adds the clips' sound together, one second at a time. */
class Mixer {
  private waiting: PlayedClip[]
  private voices: Voice[] = []
  private ducking: Float32Array | null

  constructor(clips: PlayedClip[], ducking: Float32Array | null) {
    this.ducking = ducking
    this.waiting = [...clips]
  }

  async second(time: number, duration: number): Promise<AudioBuffer> {
    const start = Math.round(time * RATE)
    const end = Math.min(start + RATE, Math.round(duration * RATE))
    const length = Math.max(1, end - start)
    const mix: [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] = [new Float32Array(length), new Float32Array(length)]

    for (const clip of this.waiting.filter((c) => c.start * RATE < end)) {
      const blocks = clipSound(clip, mediaOf(clip.sourceId)!, clip.start, this.ducking)[Symbol.asyncIterator]()
      this.voices.push({ clip, blocks, block: null, at: Math.round(clip.start * RATE) })
    }
    this.waiting = this.waiting.filter((c) => c.start * RATE >= end)

    for (const voice of this.voices) {
      while (voice.at < end) {
        if (!voice.block) {
          const next = await voice.blocks.next()
          if (next.done) {
            voice.at = Infinity
            break
          }
          voice.block = next.value
        }
        const size = voice.block[0].length
        const from = Math.max(0, start - voice.at)
        const to = Math.min(size, end - voice.at)
        for (let c = 0; c < 2; c++) {
          for (let i = from; i < to; i++) mix[c][voice.at - start + i] += voice.block[c][i] * voice.clip.volume
        }
        if (to < size) break
        voice.at += size
        voice.block = null
      }
    }
    this.voices = this.voices.filter((v) => v.at !== Infinity && endOf(v.clip) * RATE > end - RATE)

    for (const channel of mix) for (let i = 0; i < length; i++) channel[i] = Math.max(-1, Math.min(1, channel[i]))
    const buffer = new AudioBuffer({ length, numberOfChannels: 2, sampleRate: RATE })
    mix.forEach((channel, c) => buffer.copyToChannel(channel, c))
    return buffer
  }

  async close() {
    await Promise.allSettled(this.voices.map((v) => v.blocks.return?.()))
  }
}
