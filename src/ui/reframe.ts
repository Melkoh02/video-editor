import { create } from 'zustand'
import { calm, settleIn, tween } from '../editor/motion'
import { clipRect } from '../editor/picture'
import { ASPECTS, update, useEditor } from '../editor/store'
import type { Clip, PixelClip } from '../editor/timeline'

type Framing = Pick<PixelClip, 'scale' | 'x' | 'y'>
type Flight = { goal: Clip | null; from: Framing; amount: number }

/** A clip on its way to a new framing. Only the preview shows it: the project already has the end. */
export const useReframe = create<Flight>(() => ({ goal: null, from: { scale: 1, x: 0, y: 0 }, amount: 1 }))

/** The clip as it looks right now. Any other edit to it ends the flight, since it is no longer the goal. */
export function shown<T extends Clip>(clip: T, { goal, from, amount } = useReframe.getState()): T {
  if (goal !== clip || clip.kind === 'text' || clip.kind === 'audio') return clip
  const mix = (a: number, b: number) => a + (b - a) * amount
  return { ...clip, scale: mix(from.scale, clip.scale), x: mix(from.x, clip.x), y: mix(from.y, clip.y) }
}

let stop: (() => void) | undefined

/** Change a clip's framing, with the picture gliding there. */
export function reframe(clip: PixelClip, change: Partial<PixelClip>, key: string) {
  const { sources, aspect } = useEditor.getState()
  const frame = { width: ASPECTS[aspect], height: 1 }
  const now = shown(clip)
  update(clip.id, change, key)
  stop?.()
  const goal = useEditor.getState().clips.find((c) => c.id === clip.id) as PixelClip
  if (calm()) return
  // The same size on screen, as a scale of the new way of fitting.
  const scale = (goal.scale * clipRect(now, sources, frame).width) / clipRect(goal, sources, frame).width
  useReframe.setState({ goal, from: { scale, x: now.x, y: now.y }, amount: 0 })
  stop = tween(340, (t) => useReframe.setState({ amount: settleIn(t) }), () => useReframe.setState({ goal: null, amount: 1 }))
}
