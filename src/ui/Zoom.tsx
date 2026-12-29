import { ZoomIn, ZoomOut } from 'lucide-react'
import { setZoom } from '../editor/store'
import { toAmount, toZoom, useZoom } from './zoomScale'
import { glideNext } from './slide'
import { useViewWidth } from './viewWidth'

export function Zoom() {
  const { zoom, fit } = useZoom(useViewWidth())
  const amount = toAmount(zoom, fit)
  const set = (next: number) => setZoom(next < 0.01 ? null : toZoom(Math.min(1, next), fit))
  const step = (by: number) => {
    glideNext()
    set(amount + by)
  }
  return (
    <div className="zoom">
      <button type="button" className="tool" title="Zoom out" aria-label="Zoom out" disabled={amount < 0.01} onClick={() => step(-0.2)}>
        <ZoomOut />
      </button>
      <input
        type="range" aria-label="Timeline zoom" min={0} max={1} step={0.01} value={amount}
        style={{ '--fill': `${amount * 100}%` } as React.CSSProperties}
        onChange={(event) => set(event.target.valueAsNumber)}
      />
      <button type="button" className="tool" title="Zoom in" aria-label="Zoom in" disabled={amount > 0.99} onClick={() => step(0.2)}>
        <ZoomIn />
      </button>
    </div>
  )
}
