import { ALL_FORMATS, AudioBufferSink, BlobSource, CanvasSink, Input, type InputAudioTrack, type InputVideoTrack } from 'mediabunny'
import { endOf, type Source, type VideoClip } from '../editor/timeline'
import { RATE, resample, stretch, type Chunk, type Stereo } from './sound'

/** The open file behind a source. Kept outside the store: it can't be saved or compared. */
export type Media = {
  file: File
  video: InputVideoTrack
  audio: InputAudioTrack | null
  /** The file's own timestamp for what the editor calls 0 seconds. */
  origin: number
}

const library = new Map<string, Media>()
export const mediaOf = (sourceId: string) => library.get(sourceId)

export class UnreadableFile extends Error {}

/** Open a video file and describe it. Nothing is copied or uploaded. */
export async function openFile(id: string, file: File): Promise<Omit<Source, 'color'>> {
  if (!('VideoDecoder' in window)) {
    throw new UnreadableFile('This browser can’t edit video. Try a current version of Chrome, Edge or Safari.')
  }
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
  try {
    if (!(await input.canRead())) throw new UnreadableFile(`${file.name} isn’t a video this editor can read.`)
    const video = await input.getPrimaryVideoTrack()
    if (!video) throw new UnreadableFile(`${file.name} has no picture.`)
    if (!(await video.canDecode())) {
      const codec = (await video.getCodec())?.toUpperCase() ?? 'unknown'
      throw new UnreadableFile(`This device can’t decode ${file.name} (${codec} video).`)
    }
    const track = await input.getPrimaryAudioTrack()
    const audio = track && (await track.canDecode()) ? track : null
    const [origin, end, width, height, rate] = await Promise.all([
      video.getFirstTimestamp(),
      video.computeDuration(),
      video.getDisplayWidth(),
      video.getDisplayHeight(),
      video.computeFrameRateMetrics({ targetPacketCount: 60 }),
    ])
    if (!(end - origin > 0.1)) throw new UnreadableFile(`${file.name} is too short to edit.`)
    library.set(id, { file, video, audio, origin })
    return { id, name: file.name, duration: end - origin, width, height, fps: rate.bestGuessFrameRate, hasSound: !!audio }
  } catch (error) {
    input.dispose()
    throw error instanceof UnreadableFile ? error : new UnreadableFile(`${file.name} couldn’t be opened.`)
  }
}

export const sourceTime = (clip: VideoClip, time: number) => clip.offset + (time - clip.start) * clip.speed

/** Decodes frames, no larger than `limit` pixels on the long side. */
export function frameSink(media: Media, source: Source, limit: number, poolSize?: number) {
  const scale = Math.min(1, limit / Math.max(source.width, source.height))
  const width = Math.max(2, Math.round(source.width * scale))
  const height = Math.max(2, Math.round(source.height * scale))
  return new CanvasSink(media.video, { width, height, fit: 'fill', poolSize })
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

/** A clip's sound from `time` to its end, at the clip's speed, in 48 kHz blocks. */
export function clipSound(clip: VideoClip, media: Media, time: number): AsyncIterable<Stereo> {
  const from = sourceTime(clip, time)
  const to = clip.offset + clip.duration * clip.speed
  if (clip.speed === 1) return resample(decodeSound(media, from, to), from, to)
  // The stretcher looks slightly past the end to finish its last slice.
  const extra = to + 0.1
  return stretch(resample(decodeSound(media, from, extra), from, extra), clip.speed, Math.round((endOf(clip) - time) * RATE))
}
