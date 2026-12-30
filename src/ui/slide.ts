import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { calm, SPRING } from '../editor/motion'
import { useEditor } from '../editor/store'
import { endOf, type Clip } from '../editor/timeline'

/** Like SPRING with less bounce, for longer ways. The same curve is --soft-spring in styles.css. */
const SOFT_SPRING = 'cubic-bezier(.25, 1.18, .4, 1)'
const OUT = 'cubic-bezier(.2, .8, .2, 1)'

let asked = false
/** Let the next change of scale glide. Sliders and pinches don't: they already follow the hand. */
export const glideNext = () => {
  asked = true
}

/** The clip under the pointer, which moves exactly with it. */
type Held = { id: string; trimming: boolean } | null
type Place = { left: number; bottom: number; width: number }
type Seen = { places: Map<string, Place>; elements: Map<string, HTMLElement>; clips: Clip[]; projectId: string; zoom: number }

/** The clip a new one was cut from, if that is where it came from. */
export function cutFrom(before: Clip[], added: Clip): string | undefined {
  return before.find((c) => c.track === added.track && c.start < added.start - 1e-6 && Math.abs(endOf(c) - endOf(added)) < 1e-6)?.id
}

/** How far a running animation has the element from its place. */
function offsetOf(element: HTMLElement) {
  const [x = 0, y = 0] = getComputedStyle(element).translate.split(' ').map((part) => parseFloat(part) || 0)
  return { x, y }
}

const placeOf = ({ style }: HTMLElement): Place => ({
  left: parseFloat(style.left) || 0,
  bottom: parseFloat(style.bottom) || 0,
  width: parseFloat(style.width) || 0,
})

/**
 * Slides whatever carries `data-slide` from where it was to where it now belongs:
 * after an edit, and after a change of scale that asked for it.
 */
export function useSlide(scroller: RefObject<HTMLElement | null>, clips: Clip[], zoom: number) {
  const held = useRef<Held>(null)
  const seen = useRef<Seen | null>(null)
  const scrolled = useRef(0)
  const running = useRef(new Map<string, Animation>())

  useEffect(() => {
    const element = scroller.current
    if (!element) return
    const onScroll = () => (scrolled.current = element.scrollLeft)
    element.addEventListener('scroll', onScroll, { passive: true })
    return () => element.removeEventListener('scroll', onScroll)
  }, [scroller])

  useLayoutEffect(() => {
    const root = scroller.current!
    const { projectId, time } = useEditor.getState()
    const before = seen.current
    const elements = new Map([...root.querySelectorAll<HTMLElement>('[data-slide]')].map((e) => [e.dataset.slide!, e]))
    const places = new Map([...elements].map(([key, element]) => [key, placeOf(element)]))
    seen.current = { places, elements, clips, projectId, zoom }
    const rescaled = !!before && before.zoom !== zoom
    const edited = !!before && before.clips !== clips
    const smooth = asked
    asked = false
    if (!before || (!rescaled && !edited)) return
    const scrollBy = rescaled ? root.scrollLeft - scrolled.current : 0
    scrolled.current = root.scrollLeft

    const play = (key: string, element: HTMLElement, frames: Keyframe[], duration: number, easing: string) => {
      running.current.get(key)?.cancel()
      const animation = element.animate(frames, { duration, easing })
      running.current.set(key, animation)
      animation.onfinish = () => running.current.get(key) === animation && running.current.delete(key)
    }

    if (before.projectId !== projectId || calm() || held.current?.trimming || !(smooth || edited)) {
      for (const animation of running.current.values()) animation.cancel()
      running.current.clear()
      return
    }

    const [duration, easing] = edited ? [320, SOFT_SPRING] : [240, OUT]
    for (const [key, element] of elements) {
      if (key === 'playhead') {
        // At the same moment, only the scale is different.
        const x = time * before.zoom - time * zoom + scrollBy + offsetOf(element).x
        if (rescaled && Math.abs(x) > 0.5) play(key, element, [{ translate: `${x}px` }, { translate: '0px' }], duration, easing)
        continue
      }
      const to = places.get(key)!
      const from = before.places.get(key)
      if (!from) continue
      const mine = held.current?.id === key
      const moved = from.bottom !== to.bottom || (!mine && (from.left !== to.left || from.width !== to.width || scrollBy !== 0))
      if (!moved) continue
      const offset = offsetOf(element)
      const x = mine ? 0 : from.left - to.left + scrollBy + offset.x
      const y = to.bottom - from.bottom + offset.y
      // Until it is stopped, a running animation still says how wide the clip looks.
      const width = running.current.has(key) ? parseFloat(getComputedStyle(element).width) : from.width
      const start: Keyframe = { translate: `${x}px ${y}px` }
      const end: Keyframe = { translate: '0px 0px' }
      if (!mine && to.width && width !== to.width) {
        start.width = `${width}px`
        end.width = `${to.width}px`
      }
      play(key, element, [start, end], duration, easing)
    }

    const was = new Set(before.clips.map((c) => c.id))
    clips.forEach((clip) => {
      const element = elements.get(clip.id)
      if (was.has(clip.id) || !element) return
      const other = cutFrom(before.clips, clip)
      const rest = other && elements.get(other)
      if (rest) {
        // The two halves part a little and close up again.
        play(clip.id, element, [{ translate: '0px' }, { translate: '5px', offset: 0.3 }, { translate: '0px' }], 280, 'ease-out')
        play(other, rest, [{ translate: '0px' }, { translate: '-5px', offset: 0.3 }, { translate: '0px' }], 280, 'ease-out')
      } else play(clip.id, element, [{ opacity: 0, scale: 0.86 }, { opacity: 1, scale: 1 }], 280, SPRING)
    })

    const now = new Set(clips.map((c) => c.id))
    for (const { id } of before.clips) {
      const element = before.elements.get(id)
      if (now.has(id) || !element || element.isConnected) continue
      // React is done with this one, so it can be shown a moment longer as it leaves.
      running.current.get(id)?.cancel()
      running.current.delete(id)
      element.setAttribute('inert', '')
      element.removeAttribute('data-slide')
      element.style.pointerEvents = 'none'
      root.querySelector('.rows')!.append(element)
      const leaving = element.animate([{ opacity: 1, scale: 1 }, { opacity: 0, scale: 0.9 }], { duration: 140, easing: 'ease-in', fill: 'forwards' })
      leaving.onfinish = () => element.remove()
    }
  })

  /** The pointer takes a clip: nothing else may move it now. */
  const hold = (next: Held) => {
    held.current = next
    if (!next) return
    running.current.get(next.id)?.cancel()
    running.current.delete(next.id)
  }
  return hold
}
