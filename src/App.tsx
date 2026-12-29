import { useEffect } from 'react'
import { addFiles, pickerId } from './editor/project'
import { startPreview } from './media/preview'
import { Shortcuts } from './ui/Shortcuts'
import { Header } from './ui/Header'
import { Notice } from './ui/Notice'
import { Stage } from './ui/Stage'
import { Timeline } from './ui/Timeline'
import { Actions, Transport } from './ui/Toolbar'
import { useShortcuts } from './ui/useShortcuts'

export function App() {
  useEffect(startPreview, [])
  useShortcuts()
  return (
    <div
      className="app"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault()
        addFiles([...event.dataTransfer.files])
      }}
    >
      <Header />
      <Stage />
      <Transport />
      <Timeline />
      <Actions />
      <Notice />
      <Shortcuts />
      <input
        id={pickerId}
        type="file"
        accept="video/*,audio/*,image/*"
        multiple
        hidden
        onChange={(event) => {
          addFiles([...(event.target.files ?? [])])
          event.target.value = ''
        }}
      />
    </div>
  )
}
