import { useEffect } from 'react'
import { useEditor } from '../editor/store'
import { totalDuration } from '../editor/timeline'

/** Advances the playhead while playing, and stops at the end. */
export function usePlayback() {
  const playing = useEditor((s) => s.playing)
  useEffect(() => {
    if (!playing) return
    let last = performance.now()
    let request = requestAnimationFrame(function tick(now) {
      const { time, clips } = useEditor.getState()
      const end = totalDuration(clips)
      const next = time + Math.max(0, now - last) / 1000
      last = now
      if (next >= end) {
        useEditor.setState({ time: end, playing: false })
        return
      }
      useEditor.setState({ time: next })
      request = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(request)
  }, [playing])
}
