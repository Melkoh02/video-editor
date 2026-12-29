import { useEffect, useId, useRef, useState, type ReactNode } from 'react'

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

/** A button that opens a small panel: beside it on a desktop, a bottom sheet on a phone. */
export function Menu({ label, trigger, className = 'tool', align = 'left', disabled, children }: Props) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const id = useId()
  const visible = open && !disabled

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
      {visible && (
        <div className="panel" id={id} role="group" aria-label={label} data-align={align}>
          <h2>{label}</h2>
          {typeof children === 'function' ? children(() => setOpen(false)) : children}
        </div>
      )}
    </div>
  )
}
