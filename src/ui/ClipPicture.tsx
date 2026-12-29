import { useEffect, useRef } from 'react'
import { LEVELS, levelAt } from '../editor/ducking'
import { useEditor } from '../editor/store'
import { isPlayed, type AudioClip, type PixelClip, type Source } from '../editor/timeline'
import { analysisOf, duckingOf, thumbAt, useAnalysisVersion, useAnyAnalysisVersion } from '../media/analysis'

const STRIP = 26
const WAVE = 14
const SOUND_ONLY = 20
const MAX_WIDTH = 6000

type Props = { clip: PixelClip | AudioClip; source: Source; width: number }

/** A clip's film strip with its sound underneath. */
export function ClipPicture({ clip, source, width }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const { start, duration, sourceId } = clip
  const { offset, speed, volume, muted } = isPlayed(clip) ? clip : { offset: 0, speed: 1, volume: 0, muted: true }
  const level = muted ? 0 : volume
  // Photos have no sound to show, and sound has no picture.
  const strip = clip.kind === 'audio' ? 0 : clip.kind === 'image' ? STRIP + WAVE : STRIP
  const wave = clip.kind === 'audio' ? SOUND_ONLY : clip.kind === 'image' ? 0 : WAVE
  const version = useAnalysisVersion(sourceId)
  const lowered = clip.kind === 'audio' && clip.duck
  // Only lowered music looks different when other clips change.
  const around = useEditor((s) => (lowered ? s.clips : null))
  const anyVersion = useAnyAnalysisVersion(lowered)

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    const drawn = Math.min(MAX_WIDTH, Math.max(1, Math.round(width)))
    const density = Math.min(2, window.devicePixelRatio || 1)
    ctx.canvas.width = drawn * density
    ctx.canvas.height = (strip + wave) * density
    ctx.scale(density, density)
    const secondsAt = (x: number) => offset + (x / drawn) * duration * speed

    ctx.fillStyle = 'rgba(0, 0, 0, .25)'
    ctx.fillRect(0, 0, drawn, strip)
    const thumbWidth = Math.max(4, (strip * source.width) / source.height)
    for (let x = 0; strip && x < drawn; x += thumbWidth) {
      const thumb = thumbAt(sourceId, secondsAt(x))
      if (thumb) ctx.drawImage(thumb, x, 0, thumbWidth, strip)
    }

    const levels = analysisOf(sourceId)?.levels
    if (!wave || !source.hasSound || !levels) return
    const ducking = around && duckingOf(around)
    ctx.fillStyle = 'rgba(0, 0, 0, .55)'
    for (let x = 1; x < drawn; x += 3) {
      const from = Math.floor(secondsAt(x) * LEVELS)
      const to = Math.max(from + 1, Math.floor(secondsAt(x + 3) * LEVELS))
      let peak = 0
      for (let i = from; i < to && i < levels.length; i++) peak = Math.max(peak, levels[i])
      const shown = ducking ? level * levelAt(ducking, start + (x / drawn) * duration) : level
      const height = Math.max(1, Math.min(1, peak * shown) * (wave - 3))
      ctx.fillRect(x, strip + (wave - height) / 2, 1.5, height)
    }
  }, [sourceId, source, offset, speed, duration, width, level, version, strip, wave, start, around, anyVersion])

  return <canvas ref={canvas} style={{ height: strip + wave }} aria-hidden />
}
