import { addVideo } from './editor/store'
import { Header } from './ui/Header'
import { Stage } from './ui/Stage'
import { Timeline } from './ui/Timeline'
import { Actions, Transport } from './ui/Toolbar'
import { usePlayback } from './ui/usePlayback'
import { useShortcuts } from './ui/useShortcuts'

export function App() {
  usePlayback()
  useShortcuts()
  return (
    <div
      className="app"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault()
        addVideo()
      }}
    >
      <Header />
      <Stage />
      <Transport />
      <Timeline />
      <Actions />
    </div>
  )
}
