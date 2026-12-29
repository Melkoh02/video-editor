import type { Clip, Source, VideoClip } from '../editor/timeline'

/** Pretend footage, so the design can be judged before real files are supported. */
const sources: Source[] = [
  { id: 'coast', name: 'DJI_0078.MP4', duration: 24, width: 1920, height: 1080, color: '#74b8ee' },
  { id: 'train', name: 'IMG_4021.MOV', duration: 18, width: 1920, height: 1080, color: '#f0c64a' },
  { id: 'night', name: 'GX010233.MP4', duration: 31, width: 1920, height: 1080, color: '#f28a72' },
  { id: 'balloon', name: 'PXL_1642.mp4', duration: 15, width: 1080, height: 1920, color: '#79cf9f' },
]
export const sampleSources = Object.fromEntries(sources.map((s) => [s.id, s]))

const video = (id: string, sourceId: string, start: number, duration: number, offset = 0): VideoClip => ({
  id, kind: 'video', sourceId, track: 0, start, duration, offset,
  speed: 1, volume: 1, muted: false, fit: 'fill', scale: 1, x: 0, y: 0,
})

export const sampleClips: Clip[] = [
  video('c1', 'coast', 0, 6.5, 2),
  video('c2', 'train', 6.5, 5, 4),
  video('c3', 'coast', 11.5, 3.5, 14),
  video('c4', 'night', 15, 7, 6),
  { ...video('c5', 'balloon', 7.5, 5, 1), track: 1, fit: 'fit', scale: 0.62, x: 0.34, y: 0.12 },
  {
    id: 'c6', kind: 'text', text: 'Weekend on the coast', track: 1, start: 1, duration: 4,
    x: 0, y: 0.3, size: 0.11, color: '#ffffff', plate: false,
  },
]

export function nextSample(id: string, start: number, clips: Clip[]): VideoClip {
  const added = clips.filter((c) => c.kind === 'video').length
  const source = sources[added % sources.length]
  return video(id, source.id, start, Math.min(8, source.duration))
}
