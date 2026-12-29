import { Plus } from 'lucide-react'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { calm, SPRING } from '../editor/motion'
import { pickFiles } from '../editor/project'
import { ASPECTS, edit, select, useEditor, useSelected } from '../editor/store'
import { clipRect, drawPicture, loadTextFont, type Size } from '../editor/picture'
import { isActive, isPicture, visibleTime, withBlends, type Clip, type PictureClip } from '../editor/timeline'
import { onFrame, previewFrame } from '../media/preview'
import { drag, dragKey } from './drag'
import { shown, useReframe } from './reframe'
import { useSize } from './useSize'

/** The picture, with the selected clip's frame over it. */
export function Stage() {
  const area = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const available = useSize(area)
  const ratio = useEditor((s) => ASPECTS[s.aspect])
  const empty = useEditor((s) => s.clips.length === 0)
  const width = Math.floor(Math.min(available.width, available.height * ratio))
  const frame = { width, height: Math.floor(width / ratio) }

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx || !width) return
    const size = { width, height: Math.floor(width / ratio) }
    const density = window.devicePixelRatio || 1
    ctx.canvas.width = Math.round(size.width * density)
    ctx.canvas.height = Math.round(size.height * density)
    const draw = () => {
      const { clips, sources, time: playhead } = useEditor.getState()
      const time = visibleTime(clips, playhead)
      ctx.setTransform(density, 0, 0, density, 0, 0)
      drawPicture(ctx, withBlends(clips.map((clip) => shown(clip))), sources, time, size, (clip) => previewFrame(clip, time))
    }
    draw()
    // Text is measured and drawn with the web font once it arrives.
    let live = true
    loadTextFont().then(() => live && draw())
    const unsubscribe = useEditor.subscribe(draw)
    const stopFlight = useReframe.subscribe(draw)
    const stopFrames = onFrame(draw)
    return () => {
      live = false
      unsubscribe()
      stopFlight()
      stopFrames()
    }
  }, [width, ratio, empty])

  // A picture that appears, or takes another shape, settles into place.
  useEffect(() => {
    if (!calm()) canvas.current?.parentElement!.animate([{ opacity: 0.3, scale: 0.96 }, { opacity: 1, scale: 1 }], { duration: 340, easing: SPRING })
  }, [ratio, empty])

  return (
    <main className="stage" ref={area}>
      {empty ? (
        <button type="button" className="empty" onClick={pickFiles}>
          <Plus />
          <strong>Add your videos</strong>
          <span>Photos and music work too. Everything stays on this device.</span>
        </button>
      ) : (
        <div className="picture" style={frame} onPointerDown={(event) => pickClip(event, frame)}>
          <canvas ref={canvas} aria-label="Preview" role="img" />
          <Selection frame={frame} />
        </div>
      )}
    </main>
  )
}

/** Select the top clip under the pointer, then let the same press drag it. */
function pickClip(event: PointerEvent<HTMLElement>, frame: Size) {
  const { clips, sources, time: playhead } = useEditor.getState()
  const time = visibleTime(clips, playhead)
  const box = event.currentTarget.getBoundingClientRect()
  const x = event.clientX - box.left
  const y = event.clientY - box.top
  const hit = clips
    .filter(isPicture)
    .filter((c) => isActive(c, time))
    .sort((a, b) => b.track - a.track)
    .find((c) => {
      const r = clipRect(c, sources, frame)
      return x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height
    })
  select(hit?.id ?? null)
  if (hit) dragPosition(event, hit, frame)
}

function change(id: string, value: Partial<Clip>, key: string) {
  const { clips } = useEditor.getState()
  edit({ clips: clips.map((c) => (c.id === id ? ({ ...c, ...value } as Clip) : c)) }, key)
}

function dragPosition(event: PointerEvent, clip: PictureClip, frame: Size) {
  const key = dragKey()
  const settle = (offset: number, pixels: number) => (Math.abs(offset * pixels) < 6 ? 0 : offset)
  drag(event, {
    onMove: (_, dx, dy) =>
      change(clip.id, {
        x: settle(clip.x + dx / frame.width, frame.width),
        y: settle(clip.y + dy / frame.height, frame.height),
      }, key),
  })
}

function dragSize(event: PointerEvent, clip: PictureClip, centre: { x: number; y: number }) {
  event.stopPropagation()
  const key = dragKey()
  const from = Math.hypot(event.clientX - centre.x, event.clientY - centre.y)
  drag(event, {
    onMove: (move) => {
      const factor = Math.hypot(move.clientX - centre.x, move.clientY - centre.y) / from
      if (clip.kind === 'text') change(clip.id, { size: Math.min(0.6, Math.max(0.03, clip.size * factor)) }, key)
      else change(clip.id, { scale: Math.min(3, Math.max(0.1, clip.scale * factor)) }, key)
    },
  })
}

function Selection({ frame }: { frame: Size }) {
  const clip = useSelected()
  const sources = useEditor((s) => s.sources)
  const flight = useReframe()
  const visible = useEditor((s) => !!clip && isActive(clip, visibleTime(s.clips, s.time)))
  const box = useRef<HTMLDivElement>(null)
  const [, fontReady] = useState(false)
  useEffect(() => {
    loadTextFont().then(() => fontReady(true))
  }, [])
  if (!clip || !isPicture(clip) || !visible) return null
  const rect = clipRect(shown(clip, flight), sources, frame)
  return (
    <div
      key={clip.id}
      ref={box}
      className="selection"
      style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }}
    >
      {['nw', 'ne', 'sw', 'se'].map((corner) => (
        <i
          key={corner}
          data-corner={corner}
          onPointerDown={(event) => {
            const r = box.current!.getBoundingClientRect()
            dragSize(event, clip, { x: r.left + r.width / 2, y: r.top + r.height / 2 })
          }}
        />
      ))}
    </div>
  )
}
