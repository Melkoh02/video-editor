import type { PointerEvent as ReactPointerEvent } from 'react'

type Handlers = {
  /** Called once the pointer has clearly moved, so a click never edits anything. */
  onStart?: () => void
  onMove: (event: PointerEvent, dx: number, dy: number) => void
  onEnd?: () => void
}

const SLOP = 4

/** Follow a pointer until it lifts, wherever it goes on the page. */
export function drag(down: ReactPointerEvent, { onStart, onMove, onEnd }: Handlers) {
  let started = false
  const move = (event: PointerEvent) => {
    if (event.pointerId !== down.pointerId) return
    const dx = event.clientX - down.clientX
    const dy = event.clientY - down.clientY
    if (!started) {
      if (Math.hypot(dx, dy) < SLOP) return
      started = true
      onStart?.()
    }
    onMove(event, dx, dy)
  }
  const end = (event: PointerEvent) => {
    if (event.pointerId !== down.pointerId) return
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', end)
    window.removeEventListener('pointercancel', end)
    if (started) onEnd?.()
  }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', end)
  window.addEventListener('pointercancel', end)
}

let count = 0
/** A fresh undo key, so each drag undoes as one step. */
export const dragKey = () => `drag:${count++}`
