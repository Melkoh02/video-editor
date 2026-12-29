import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type RefObject } from 'react'
import * as editor from '../editor/store'
import { useEditor } from '../editor/store'
import { endOf, findGaps, moveClip, totalDuration, trackCount, trimClip, type Clip } from '../editor/timeline'
import { ClipPicture } from './ClipPicture'
import { drag, dragKey } from './drag'
import { formatTime } from './format'
import { useSize } from './useSize'
import { setViewWidth } from './viewWidth'
import { PAD, toAmount, toZoom, useZoom } from './zoomScale'

const ROW = 62
const SNAP = 8
const STEPS = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300]

export function Timeline() {
  const scroller = useRef<HTMLDivElement>(null)
  const { width, height } = useSize(scroller)
  const { zoom, fit } = useZoom(width)
  const clips = useEditor((s) => s.clips)
  const [snapAt, setSnapAt] = useState<number | null>(null)
  const duration = totalDuration(clips)
  const tracks = trackCount(clips)

  useEffect(() => setViewWidth(width), [width])
  // The bottom layer is the main one: start there when they don't all fit.
  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight
  }, [height])
  useKeepPlayheadVisible(scroller, zoom)
  useWheelZoom(scroller, zoom, fit)

  const timeAt = (clientX: number) => {
    const element = scroller.current!
    return (clientX - element.getBoundingClientRect().left + element.scrollLeft - PAD) / zoom
  }
  const scrub = (event: PointerEvent) => {
    if (event.button !== 0) return
    editor.pause()
    editor.seek(timeAt(event.clientX))
    drag(event, { onMove: (move) => editor.seek(timeAt(move.clientX)) })
  }

  const snapper = (movingId: string) => {
    const { clips: all, time } = useEditor.getState()
    const targets = [0, time, ...all.filter((c) => c.id !== movingId).flatMap((c) => [c.start, endOf(c)])]
    /** Shift a moving clip so whichever of its edges is closest to a target lands on it. */
    return (edges: number[]) => {
      let best = { shift: 0, at: null as number | null, distance: SNAP / zoom }
      for (const edge of edges)
        for (const at of targets)
          if (Math.abs(at - edge) < best.distance) best = { shift: at - edge, at, distance: Math.abs(at - edge) }
      setSnapAt(best.at)
      return best.shift
    }
  }

  /** While dragging, keep the scale still even if the project grows or shrinks. */
  const holdZoom = () => {
    const before = useEditor.getState().zoom
    return {
      onStart: () => editor.setZoom(zoom),
      onEnd: () => {
        setSnapAt(null)
        editor.setZoom(before)
        editor.finishDrag()
      },
    }
  }

  const startMove = (event: PointerEvent, clip: Clip) => {
    if (event.button !== 0) return
    event.stopPropagation()
    // On touch the first tap selects; after that a drag moves instead of scrolling.
    const wasSelected = useEditor.getState().selectedId === clip.id
    editor.select(clip.id)
    if (event.pointerType === 'touch' && !wasSelected) return
    const original = useEditor.getState().clips
    const snap = snapper(clip.id)
    const grabbed = timeAt(event.clientX) - clip.start
    const key = dragKey()
    drag(event, {
      ...holdZoom(),
      onMove: (move, _, dy) => {
        scrollAtEdges(scroller.current!, move.clientX)
        const pointer = timeAt(move.clientX)
        const raw = pointer - grabbed
        const start = raw + snap([raw, raw + clip.duration])
        const track = Math.min(tracks, Math.max(0, clip.track - Math.round(dy / ROW)))
        editor.edit({ clips: moveClip(original, clip.id, track, start, pointer) }, key)
      },
    })
  }

  const startTrim = (event: PointerEvent, clip: Clip, edge: 'start' | 'end') => {
    if (event.button !== 0) return
    event.stopPropagation()
    editor.select(clip.id)
    editor.pause()
    const { clips: original, sources } = useEditor.getState()
    const limit = clip.kind === 'video' ? sources[clip.sourceId].duration : undefined
    const snap = snapper(clip.id)
    const grabbed = timeAt(event.clientX) - (edge === 'start' ? clip.start : endOf(clip))
    const key = dragKey()
    drag(event, {
      ...holdZoom(),
      onMove: (move) => {
        const raw = timeAt(move.clientX) - grabbed
        const trimmed = trimClip(original, clip.id, edge, raw + snap([raw]), limit)
        const result = trimmed.find((c) => c.id === clip.id)!
        editor.edit({ clips: trimmed }, key)
        // Show the frame being cut to.
        editor.seek(edge === 'start' ? result.start : endOf(result) - editor.FRAME)
      },
    })
  }

  const step = STEPS.find((s) => s * zoom >= 64) ?? 600
  const visibleSeconds = Math.max(duration, (width - PAD) / zoom)
  const marks = Array.from({ length: Math.floor(visibleSeconds / step) + 1 }, (_, i) => i * step).filter(
    (time) => PAD + time * zoom < Math.max(width, duration * zoom + PAD * 2) - 40,
  )

  return (
    <section className="timeline" aria-label="Timeline" ref={scroller}>
      <div className="lanes" style={{ width: Math.max(width, duration * zoom + PAD * 2), '--row': `${ROW}px`, '--tracks': tracks } as CSSProperties}>
        <div className="ruler" onPointerDown={scrub}>
          {marks.map((time) => (
            <span key={time} style={{ left: PAD + time * zoom }}>{step < 1 ? time.toFixed(1) : formatTime(time, false)}</span>
          ))}
        </div>
        <div className="rows" onPointerDown={(event) => { editor.select(null); if (event.pointerType !== 'touch') scrub(event) }}>
          {findGaps(clips).map((gap) => (
            <button
              key={gap.start}
              type="button"
              className="gap"
              title="Close this gap"
              aria-label={`Close the gap at ${formatTime(gap.start)}`}
              style={{ left: PAD + gap.start * zoom, width: (gap.end - gap.start) * zoom }}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={() => editor.closeGap(gap)}
            >
              {(gap.end - gap.start) * zoom > 76 && 'Close gap'}
            </button>
          ))}
          {clips.map((clip) => (
            <ClipBlock key={clip.id} clip={clip} zoom={zoom} onMove={startMove} onTrim={startTrim} />
          ))}
        </div>
        {snapAt !== null && <i className="snap" style={{ left: PAD + snapAt * zoom }} />}
        <Playhead zoom={zoom} onPointerDown={scrub} />
      </div>
    </section>
  )
}

function Playhead({ zoom, onPointerDown }: { zoom: number; onPointerDown: (event: PointerEvent) => void }) {
  const time = useEditor((s) => s.time)
  return (
    <div className="playhead" style={{ transform: `translateX(${PAD + time * zoom}px)` }}>
      <i onPointerDown={onPointerDown} />
    </div>
  )
}

type BlockProps = {
  clip: Clip
  zoom: number
  onMove: (event: PointerEvent, clip: Clip) => void
  onTrim: (event: PointerEvent, clip: Clip, edge: 'start' | 'end') => void
}

function ClipBlock({ clip, zoom, onMove, onTrim }: BlockProps) {
  const selected = useEditor((s) => s.selectedId === clip.id)
  const source = useEditor((s) => (clip.kind === 'video' ? s.sources[clip.sourceId] : undefined))
  const width = clip.duration * zoom
  const name = clip.kind === 'text' ? clip.text : source!.name
  return (
    <div
      className="clip"
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      aria-label={`${name}, ${formatTime(clip.start)} to ${formatTime(endOf(clip))}`}
      data-kind={clip.kind}
      style={{
        left: PAD + clip.start * zoom,
        width,
        bottom: clip.track * ROW,
        '--color': source?.color,
      } as CSSProperties}
      onPointerDown={(event) => onMove(event, clip)}
      onKeyDown={(event) => event.key === 'Enter' && editor.select(clip.id)}
    >
      <span className="clip-name">
        {name}
        {clip.kind === 'video' && clip.speed !== 1 && <b>{clip.speed}×</b>}
      </span>
      {clip.kind === 'video' && <ClipPicture clip={clip} source={source!} width={width} />}
      <i className="trim" data-edge="start" onPointerDown={(event) => onTrim(event, clip, 'start')} />
      <i className="trim" data-edge="end" onPointerDown={(event) => onTrim(event, clip, 'end')} />
    </div>
  )
}

function scrollAtEdges(element: HTMLElement, clientX: number) {
  const box = element.getBoundingClientRect()
  if (clientX > box.right - 32) element.scrollLeft += 12
  else if (clientX < box.left + 32) element.scrollLeft -= 12
}

/** Turn the page when the playhead leaves the visible part of the timeline. */
function useKeepPlayheadVisible(scroller: RefObject<HTMLDivElement | null>, zoom: number) {
  useEffect(
    () =>
      useEditor.subscribe((state, previous) => {
        const element = scroller.current
        if (!element || !state.playing || state.time === previous.time) return
        const x = PAD + state.time * zoom - element.scrollLeft
        if (x < 0 || x > element.clientWidth - PAD) element.scrollLeft += x - PAD * 2
      }),
    [scroller, zoom],
  )
}

/** Ctrl + wheel, or a trackpad pinch, zooms around the pointer. */
function useWheelZoom(scroller: RefObject<HTMLDivElement | null>, zoom: number, fit: number) {
  useEffect(() => {
    const element = scroller.current
    if (!element) return
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      const amount = Math.min(1, Math.max(0, toAmount(zoom, fit) - event.deltaY * 0.0015))
      const next = toZoom(amount, fit)
      const x = event.clientX - element.getBoundingClientRect().left
      const time = (x + element.scrollLeft - PAD) / zoom
      editor.setZoom(amount < 0.01 ? null : next)
      requestAnimationFrame(() => (element.scrollLeft = PAD + time * next - x))
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => element.removeEventListener('wheel', onWheel)
  }, [scroller, zoom, fit])
}
