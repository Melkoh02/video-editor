import { ChevronDown, Redo2, Undo2 } from 'lucide-react'
import { ASPECTS, redo, rename, setAspect, undo, useEditor, type Aspect } from '../editor/store'
import { install, useInstall } from '../install'
import { Choice } from './controls'
import { toggleHelp } from './help'
import { ExportMenu } from './ExportMenu'
import { Menu } from './Menu'
import { Projects } from './Projects'

function AspectShape({ aspect }: { aspect: Aspect }) {
  const ratio = ASPECTS[aspect]
  const style = ratio >= 1 ? { width: 18, height: 18 / ratio } : { width: 18 * ratio, height: 18 }
  return <i className="shape" style={style} />
}

export function Header() {
  const name = useEditor((s) => s.name)
  const aspect = useEditor((s) => s.aspect)
  const canInstall = useInstall((s) => !!s.prompt)
  const canUndo = useEditor((s) => s.past.length > 0)
  const canRedo = useEditor((s) => s.future.length > 0)
  return (
    <header className="header">
      <input
        className="name"
        aria-label="Project name"
        value={name}
        spellCheck={false}
        onChange={(event) => rename(event.target.value)}
        onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
      />
      <Menu label="Projects" className="tool projects" trigger={<ChevronDown />}>
        {(close) => <Projects close={close} />}
      </Menu>
      <span className="push" />
      <button type="button" className="tool undo" title="Undo (Ctrl+Z)" aria-label="Undo" disabled={!canUndo} onClick={undo}>
        <Undo2 />
      </button>
      <button type="button" className="tool redo" title="Redo (Ctrl+Shift+Z)" aria-label="Redo" disabled={!canRedo} onClick={redo}>
        <Redo2 />
      </button>
      <Menu label="Settings" align="right" trigger={<><AspectShape aspect={aspect} /><b>{aspect}</b></>}>
        <Choice
          label="Picture shape"
          value={aspect}
          onChange={setAspect}
          options={(Object.keys(ASPECTS) as Aspect[]).map((value) => ({
            value,
            label: <><AspectShape aspect={value} />{value}</>,
          }))}
        />
        <button type="button" className="wide with-keyboard" onClick={toggleHelp}>Keyboard shortcuts</button>
        {canInstall && <button type="button" className="wide" onClick={install}>Install as an app</button>}
      </Menu>
      <ExportMenu />
    </header>
  )
}
