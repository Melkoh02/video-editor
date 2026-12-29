import { MAX_ZOOM, useEditor } from '../editor/store'
import { totalDuration, type Clip } from '../editor/timeline'

/** Space before 0:00 and after the last clip, in pixels. */
export const PAD = 16

export function fitZoom(clips: Clip[], viewWidth: number) {
  const seconds = Math.max(5, totalDuration(clips))
  return Math.min(MAX_ZOOM, Math.max(1, (viewWidth - PAD * 2) / seconds))
}

/** The slider runs from "everything fits" at 0 to the closest zoom at 1, evenly by ratio. */
export const toZoom = (amount: number, fit: number) => fit * (MAX_ZOOM / fit) ** amount
export const toAmount = (zoom: number, fit: number) =>
  fit >= MAX_ZOOM ? 0 : Math.min(1, Math.max(0, Math.log(zoom / fit) / Math.log(MAX_ZOOM / fit)))

export function useZoom(viewWidth: number) {
  const zoom = useEditor((s) => s.zoom)
  const fit = useEditor((s) => fitZoom(s.clips, viewWidth))
  return { zoom: zoom ?? fit, fit }
}
