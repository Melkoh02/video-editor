import { useEffect, useState } from 'react'
import { ASPECTS, pause, useEditor } from '../editor/store'
import { totalDuration } from '../editor/timeline'
import { Choice } from './controls'
import { formatTime } from './format'
import { Menu } from './Menu'

const QUALITIES = { 720: 5, 1080: 10, 2160: 40 } // short side in pixels: megabits per second
type Quality = keyof typeof QUALITIES

const even = (n: number) => Math.round(n / 2) * 2

/** Export settings. The progress is pretend until real exporting is built. */
export function ExportMenu() {
  const empty = useEditor((s) => s.clips.length === 0)
  return (
    <Menu label="Export" align="right" className="primary" disabled={empty} trigger="Export">
      <ExportPanel />
    </Menu>
  )
}

function ExportPanel() {
  const duration = useEditor((s) => totalDuration(s.clips))
  const ratio = useEditor((s) => ASPECTS[s.aspect])
  const [quality, setQuality] = useState<Quality>(1080)
  const [progress, setProgress] = useState<number | null>(null)
  const running = progress !== null && progress < 100

  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => setProgress((p) => (p === null ? null : Math.min(100, p + 2))), 60)
    return () => clearInterval(timer)
  }, [running])

  const width = even(ratio >= 1 ? quality * ratio : quality)
  const height = even(ratio >= 1 ? quality : quality / ratio)
  const megabytes = Math.max(1, Math.round((QUALITIES[quality] * duration) / 8))

  if (progress !== null) {
    return (
      <>
        <p>{running ? `Exporting, ${progress}%` : 'Design preview: no file was saved.'}</p>
        <progress max={100} value={progress} aria-label="Export progress" />
        <button type="button" className="wide" onClick={() => setProgress(null)}>
          {running ? 'Cancel' : 'Back'}
        </button>
      </>
    )
  }
  return (
    <>
      <Choice<Quality>
        label="Resolution"
        value={quality}
        onChange={setQuality}
        options={[
          { value: 720, label: '720p' },
          { value: 1080, label: '1080p' },
          { value: 2160, label: '4K' },
        ]}
      />
      <p>
        MP4, {width} × {height}
        <br />
        {formatTime(duration, false)} long, about {megabytes} MB
      </p>
      <button type="button" className="primary wide" onClick={() => { pause(); setProgress(0) }}>
        Export video
      </button>
    </>
  )
}
