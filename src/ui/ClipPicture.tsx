import { useEffect, useRef } from 'react'
import type { Source, VideoClip } from '../editor/timeline'
import { drawScene, loudness } from '../sample/scenes'

const STRIP = 26
const WAVE = 14
const MAX_WIDTH = 6000

type Props = { clip: VideoClip; source: Source; width: number }

/** A clip's film strip with its sound underneath. */
export function ClipPicture({ clip, source, width }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const { offset, speed, duration, sourceId } = clip
  const level = clip.muted ? 0 : clip.volume

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    const drawn = Math.min(MAX_WIDTH, Math.max(1, Math.round(width)))
    const density = Math.min(2, window.devicePixelRatio || 1)
    ctx.canvas.width = drawn * density
    ctx.canvas.height = (STRIP + WAVE) * density
    ctx.scale(density, density)
    const secondsAt = (x: number) => offset + (x / drawn) * duration * speed

    const thumb = (STRIP * source.width) / source.height
    for (let x = 0; x < drawn; x += thumb) {
      drawScene(ctx, sourceId, secondsAt(x), { x, y: 0, width: thumb, height: STRIP })
    }
    ctx.fillStyle = 'rgba(0, 0, 0, .55)'
    for (let x = 1; x < drawn; x += 3) {
      const height = Math.max(1, Math.min(1, loudness(sourceId, secondsAt(x)) * level) * (WAVE - 3))
      ctx.fillRect(x, STRIP + (WAVE - height) / 2, 1.5, height)
    }
  }, [sourceId, source, offset, speed, duration, width, level])

  return <canvas ref={canvas} aria-hidden />
}
