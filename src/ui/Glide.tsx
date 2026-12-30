import { useEffect, useLayoutEffect, useRef } from 'react'

/** The highlight behind the pressed button of a group. It slides over when another one is pressed. */
export function Glide() {
  const ref = useRef<HTMLElement>(null)
  const place = () => {
    const mark = ref.current
    // A last size can still be reported after the group has gone.
    if (!mark) return
    const on = mark.parentElement!.querySelector<HTMLElement>(':scope > [aria-pressed="true"]')
    const hidden = mark.dataset.on !== 'true'
    mark.dataset.on = String(!!on)
    if (!on) return
    // It has nowhere to come from the first time, so it starts in its place.
    if (hidden) mark.style.transition = 'none'
    Object.assign(mark.style, { translate: `${on.offsetLeft}px ${on.offsetTop}px`, width: `${on.offsetWidth}px`, height: `${on.offsetHeight}px` })
    if (!hidden) return
    void mark.offsetWidth
    mark.style.transition = ''
  }
  // After every render, since only the page knows which button is pressed and where it is.
  useLayoutEffect(place)
  useEffect(() => {
    const observer = new ResizeObserver(place)
    observer.observe(ref.current!.parentElement!)
    return () => observer.disconnect()
  }, [])
  return <i ref={ref} className="glide" aria-hidden="true" />
}
