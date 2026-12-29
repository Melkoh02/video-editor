import { create } from 'zustand'
import { duckCurve, LEVELS } from '../editor/ducking'
import type { Clip, Source } from '../editor/timeline'
import { frameSink, mediaOf } from './library'
import { AudioBufferSink } from 'mediabunny'

/** Small pictures and sound levels for the timeline, filled in as they are read. */
export type Analysis = {
  thumbs: (CanvasImageSource | undefined)[]
  /** Seconds between thumbs. */
  step: number
  /** Loudness from 0 to 1, `LEVELS` per second. */
  levels: Float32Array
}
const THUMB = 160
const MAX_THUMBS = 90

const analyses = new Map<string, Analysis>()
export const analysisOf = (sourceId: string) => analyses.get(sourceId)

/** Goes up whenever there is more to draw. */
const useVersion = create<Record<string, number>>(() => ({}))
export const useAnalysisVersion = (sourceId: string) => useVersion((s) => s[sourceId] ?? 0)
const publish = (id: string) => useVersion.setState((s) => ({ [id]: (s[id] ?? 0) + 1 }))

/** The same, for every file at once. Stays at 0 unless it's wanted. */
export const useAnyAnalysisVersion = (wanted: boolean) => useVersion((s) => !wanted ? 0 : Object.values(s).reduce((sum, version) => sum + version, 0))

/** How much music marked for it is lowered, as far as the files have been read. */
export const duckingOf = (clips: Clip[]) => duckCurve(clips, (id) => analyses.get(id)?.levels)

let queue: Promise<unknown> = Promise.resolve()
/** Resolves once every file opened so far has been read. */
export const analysed = () => queue

/** One file at a time, so the preview keeps enough of the decoder. */
export function analyse(source: Source) {
  if (source.kind === 'image') {
    analyses.set(source.id, { thumbs: [mediaOf(source.id)!.image!], step: 1, levels: new Float32Array() })
    return
  }
  const count = Math.min(MAX_THUMBS, Math.max(1, Math.ceil(source.duration)))
  const analysis: Analysis = {
    thumbs: [],
    step: source.duration / count,
    levels: new Float32Array(Math.ceil(source.duration * LEVELS)),
  }
  analyses.set(source.id, analysis)
  queue = queue
    .then(() => (source.kind === 'video' ? readThumbs(source, analysis, count) : undefined))
    .then(() => readLevels(source, analysis))
    .catch((error) => console.warn(`Couldn't finish reading ${source.name}`, error))
}

async function readThumbs(source: Source, analysis: Analysis, count: number) {
  const media = mediaOf(source.id)!
  const times = Array.from({ length: count }, (_, i) => media.origin + i * analysis.step)
  let index = 0
  for await (const frame of frameSink(media, source, THUMB).canvasesAtTimestamps(times)) {
    analysis.thumbs[index++] = frame?.canvas
    if (index < 8 || index % 8 === 0) publish(source.id)
  }
  publish(source.id)
}

async function readLevels(source: Source, analysis: Analysis) {
  const media = mediaOf(source.id)!
  if (!media.audio) return
  let published = performance.now()
  for await (const { buffer, timestamp } of new AudioBufferSink(media.audio).buffers()) {
    const samples = buffer.getChannelData(0)
    const start = (timestamp - media.origin) * LEVELS
    const perSample = LEVELS / buffer.sampleRate
    for (let i = 0; i < samples.length; i += 4) {
      const slot = Math.floor(start + i * perSample)
      if (slot < 0 || slot >= analysis.levels.length) continue
      const level = Math.abs(samples[i])
      if (level > analysis.levels[slot]) analysis.levels[slot] = level
    }
    if (performance.now() - published > 400) {
      published = performance.now()
      publish(source.id)
    }
  }
  publish(source.id)
}

export function thumbAt(sourceId: string, seconds: number) {
  const analysis = analyses.get(sourceId)
  if (!analysis?.thumbs.length) return undefined
  return analysis.thumbs[Math.min(analysis.thumbs.length - 1, Math.max(0, Math.round(seconds / analysis.step)))]
}
