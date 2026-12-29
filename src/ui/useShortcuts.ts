import { useEffect } from 'react'
import * as editor from '../editor/store'
import { toggleHelp } from './help'
import { totalDuration } from '../editor/timeline'

export function useShortcuts() {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement
      if (target.closest('input:not([type=range]), textarea')) return
      if (event.key === '?') {
        event.preventDefault()
        toggleHelp()
        return
      }
      if (document.querySelector('dialog[open]')) return
      const onSlider = target.matches('input[type=range]')
      const command = event.ctrlKey || event.metaKey
      const key = event.key.toLowerCase()
      const { time, clips } = editor.useEditor.getState()

      const run = (action: () => void) => {
        event.preventDefault()
        action()
      }
      if (command) {
        if (key === 'z') run(event.shiftKey ? editor.redo : editor.undo)
        else if (key === 'y') run(editor.redo)
        else if (key === 'd') run(editor.duplicate)
        return
      }
      if (event.altKey) return
      if (key === ' ') {
        // Keyboard users still press focused buttons with Space.
        if (!target.matches('button:focus-visible')) run(editor.togglePlay)
      } else if (key === 's') run(editor.split)
      else if (key === 't') run(editor.addText)
      else if (key === 'delete' || key === 'backspace') run(() => editor.remove({ ripple: event.shiftKey }))
      else if (key === '[') run(() => editor.trimToPlayhead('start'))
      else if (key === ']') run(() => editor.trimToPlayhead('end'))
      else if (key === 'escape') editor.select(null)
      else if (onSlider) return
      else if (key === 'arrowleft') run(() => editor.seek(time - (event.shiftKey ? 1 : editor.FRAME)))
      else if (key === 'arrowright') run(() => editor.seek(time + (event.shiftKey ? 1 : editor.FRAME)))
      else if (key === 'home') run(() => editor.seek(0))
      else if (key === 'end') run(() => editor.seek(totalDuration(clips)))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
