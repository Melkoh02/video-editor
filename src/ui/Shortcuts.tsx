import { X } from 'lucide-react'
import { HELP_ID, toggleHelp } from './help'

const SHORTCUTS = [
  ['Play or pause', 'Space'],
  ['Split', 'S'],
  ['Trim start to playhead', '['],
  ['Trim end to playhead', ']'],
  ['Delete', 'Del'],
  ['Delete and close the space', 'Shift Del'],
  ['Duplicate', 'Ctrl D'],
  ['Add text', 'T'],
  ['Undo', 'Ctrl Z'],
  ['Redo', 'Ctrl Shift Z'],
  ['One frame back or forward', '← →'],
  ['One second back or forward', 'Shift ← →'],
  ['Start or end', 'Home End'],
  ['Zoom the timeline', 'Ctrl Wheel'],
  ['Show this list', '?'],
]

const isMac = /Mac|iPhone|iPad/.test(navigator.userAgent)

export function Shortcuts() {
  return (
    <dialog id={HELP_ID} className="help" aria-label="Keyboard shortcuts" onClick={(event) => event.target === event.currentTarget && toggleHelp()}>
      <div>
        <header>
          <h2>Keyboard shortcuts</h2>
          <button type="button" className="tool" aria-label="Close" onClick={toggleHelp}><X /></button>
        </header>
        <dl>
          {SHORTCUTS.map(([action, keys]) => (
            <div key={action}>
              <dt>{action}</dt>
              <dd>{keys.split(' ').map((key) => <kbd key={key}>{isMac && key === 'Ctrl' ? '⌘' : key}</kbd>)}</dd>
            </div>
          ))}
        </dl>
      </div>
    </dialog>
  )
}
