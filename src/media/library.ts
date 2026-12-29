import { ALL_FORMATS, AudioBufferSink, BlobSource, CanvasSink, Input, type InputAudioTrack, type InputVideoTrack } from 'mediabunny'
import { levelAt } from '../editor/ducking'
import { endOf, fadeLevel, type PlayedClip, type Source } from '../editor/timeline'
import { RATE, resample, stretch, type Chunk, type Stereo } from './sound'

/** The open file behind a source. Kept outside the store: it can't be saved or compared. */
export type Media = {
  file: File
  video: InputVideoTrack | null
  audio: InputAudioTrack | null
  image: ImageBitmap | null
  /** The file's own timestamp for what the editor calls 0 seconds. */
  origin: number
}

const library = new Map<string, Media>()
export const mediaOf = (sourceId: string) => library.get(sourceId)

export class UnreadableFile extends Error {}

type Description = Omit<Source, 'color'>
const MAX_PHOTO = 4096

/** Open a video, sound or photo and describe it. Nothing is uploaded. */
export const openFile = (id: string, file: File): Promise<Description> =>
  file.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|avif|heic|heif)$/i.test(file.name) ? openPhoto(id, file) : openMedia(id, file)

async function openPhoto(id: string, file: File): Promise<Description> {
  let image: ImageBitmap
  try {
    image = await createImageBitmap(file)
    const scale = MAX_PHOTO / Math.max(image.width, image.height)
    if (scale < 1) {
      const full = image
      image = await createImageBitmap(full, { resizeWidth: Math.round(full.width * scale), resizeHeight: Math.round(full.height * scale), resizeQuality: 'high' })
      full.close()
    }
  } catch {
    throw new UnreadableFile(`This browser can’t open ${file.name}.`)
  }
  library.set(id, { file, video: null, audio: null, image, origin: 0 })
  return { id, kind: 'image', name: file.name, duration: Infinity, width: image.width, height: image.height, fps: 0, hasSound: false }
}

async function openMedia(id: string, file: File): Promise<Description> {
  if (!('VideoDecoder' in window)) {
    throw new UnreadableFile('This browser can’t edit video. Try a current version of Chrome, Edge or Safari.')
  }
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
  try {
    if (!(await input.canRead())) throw new UnreadableFile(`${file.name} isn’t a file this editor can read.`)
    const video = await input.getPrimaryVideoTrack()
    const track = await input.getPrimaryAudioTrack()
    const audio = track && (await track.canDecode()) ? track : null
    if (!video) {
      if (!audio) throw new UnreadableFile(`This device can’t play ${file.name}.`)
      const [start, end] = await Promise.all([audio.getFirstTimestamp(), audio.computeDuration()])
      const origin = Math.max(0, start)
      if (!(end - origin > 0.1)) throw new UnreadableFile(`${file.name} is too short to edit.`)
      library.set(id, { file, video, audio, image: null, origin })
      return { id, kind: 'audio', name: file.name, duration: end - origin, width: 0, height: 0, fps: 0, hasSound: true }
    }
    if (!(await video.canDecode())) {
      const codec = (await video.getCodec())?.toUpperCase() ?? 'unknown'
      throw new UnreadableFile(`This device can’t decode ${file.name} (${codec} video).`)
    }
    const [origin, end, width, height, rate] = await Promise.all([
      video.getFirstTimestamp(),
      video.computeDuration(),
      video.getDisplayWidth(),
      video.getDisplayHeight(),
      video.computeFrameRateMetrics({ targetPacketCount: 60 }),
    ])
    if (!(end - origin > 0.1)) throw new UnreadableFile(`${file.name} is too short to edit.`)
    library.set(id, { file, video, audio, image: null, origin })
    return { id, kind: 'video', name: file.name, duration: end - origin, width, height, fps: rate.bestGuessFrameRate, hasSound: !!audio }
  } catch (error) {
    input.dispose()
    throw error instanceof UnreadableFile ? error : new UnreadableFile(`${file.name} couldn’t be opened.`)
  }
}

export const sourceTime = (clip: PlayedClip, time: number) => clip.offset + (time - clip.start) * clip.speed

/** Decodes frames, no larger than `limit` pixels on the long side. */
export function frameSink(media: Media, source: Source, limit: number, poolSize?: number) {
  const scale = Math.min(1, limit / Math.max(source.width, source.height))
  const width = Math.max(2, Math.round(source.width * scale))
  const height = Math.max(2, Math.round(source.height * scale))
  return new CanvasSink(media.video!, { width, height, fit: 'fill', poolSize })
}

async function* decodeSound(media: Media, from: number, to: number): AsyncGenerator<Chunk> {
  const sink = new AudioBufferSink(media.audio!)
  for await (const { buffer, timestamp } of sink.buffers(media.origin + Math.max(0, from - 0.05), media.origin + to)) {
    yield {
      time: timestamp - media.origin,
      rate: buffer.sampleRate,
      channels: Array.from({ length: Math.min(2, buffer.numberOfChannels) }, (_, c) => buffer.getChannelData(c)),
    }
  }
}

function stretched(clip: PlayedClip, media: Media, time: number): AsyncIterable<Stereo> {
  const from = sourceTime(clip, time)
  const to = clip.offset + clip.duration * clip.speed
  if (clip.speed === 1) return resample(decodeSound(media, from, to), from, to)
  // The stretcher looks slightly past the end to finish its last slice.
  const extra = to + 0.1
  return stretch(resample(decodeSound(media, from, extra), from, extra), clip.speed, Math.round((endOf(clip) - time) * RATE))
}

/** A clip's sound from `time` to its end, at the clip's speed and with its fades and ducking, in 48 kHz blocks. */
export async function* clipSound(clip: PlayedClip, media: Media, time: number, ducking: Float32Array | null): AsyncGenerator<Stereo> {
  const lowered = clip.kind === 'audio' && clip.duck ? ducking : null
  let at = time
  for await (const block of stretched(clip, media, time)) {
    const length = block[0].length
    if (clip.fadeIn || clip.fadeOut || lowered) {
      for (let i = 0; i < length; i++) {
        const now = at + i / RATE
        const level = fadeLevel(clip, now) * (lowered ? levelAt(lowered, now) : 1)
        block[0][i] *= level
        block[1][i] *= level
      }
    }
    at += length / RATE
    yield block
  }
}
