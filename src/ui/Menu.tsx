import { memo, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { usePresence } from './usePresence'

type Props = {
  /** Names the button and titles the panel. */
  label: string
  trigger: ReactNode
  className?: string
  align?: 'left' | 'right'
  disabled?: boolean
  /** The panel's content, or a function of what closes it. */
  children: ReactNode | ((close: () => void) => ReactNode)
}

/** Keeps showing what it had while the panel leaves, even if the clip it was about is no longer selected. */
const Content = memo(({ children }: { still: boolean; children: ReactNode }) => children, (_, next) => next.still)

/** A button that opens a small panel: beside it on a desktop, a bottom sheet on a phone. */
export function Menu({ label, trigger, className = 'tool', align = 'left', disabled, children }: Props) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const id = useId()
  const visible = open && !disabled
  const { mounted, closing } = usePresence(visible)

  useEffect(() => {
    if (!visible) return
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      setOpen(false)
      button.current?.focus()
    }
    window.addEventListener('pointerdown', onPointer, true)
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('pointerdown', onPointer, true)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [visible])

  return (
    <div className="menu" ref={root}>
      <button
        ref={button}
        type="button"
        className={className}
        title={label}
        aria-label={label}
        aria-expanded={visible}
        aria-controls={visible ? id : undefined}
        disabled={disabled}
        onClick={() => setOpen(!open)}
      >
        {trigger}
      </button>
      {mounted && (
        <div className="panel" data-closing={closing} inert={closing} id={id} role="group" aria-label={label} data-align={align}>
          <Content still={closing}>
            <h2>{label}</h2>
            {typeof children === 'function' ? children(() => setOpen(false)) : children}
          </Content>
        </div>
      )}
    </div>
  )
}
