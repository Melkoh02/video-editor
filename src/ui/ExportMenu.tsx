import { useState } from 'react'
import { ASPECTS, pause, useEditor } from '../editor/store'
import { totalDuration } from '../editor/timeline'
import { exportRate } from '../media/export'
import { Choice } from './controls'
import { resetExport, saveFrame, saveToDisk, startExport, useExport } from './exporting'
import { formatTime } from './format'
import { Menu } from './Menu'

const QUALITIES = { 720: 5, 1080: 10, 2160: 40 } // short side in pixels: megabits per second at 30 fps
type Quality = keyof typeof QUALITIES

const even = (n: number) => Math.round(n / 2) * 2

export function ExportMenu() {
  const empty = useEditor((s) => s.clips.length === 0)
  const job = useExport((s) => s.job)
  const trigger = job.status === 'running' ? `${job.progress}%` : 'Export'
  return (
    <Menu label="Export" align="right" className="primary" disabled={empty && job.status === 'idle'} trigger={trigger}>
      <ExportPanel />
    </Menu>
  )
}

function ExportPanel() {
  const job = useExport((s) => s.job)
  const [quality, setQuality] = useState<Quality>(1080)
  if (job.status === 'running') {
    return (
      <>
        <p>Exporting, {job.progress}%. Keep this tab open.</p>
        <progress max={100} value={job.progress} aria-label="Export progress" />
        <button type="button" className="wide" onClick={job.cancel}>Cancel</button>
      </>
    )
  }
  if (job.status === 'done') {
    const { file } = job
    const canShare = matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })
    return (
      <>
        <p>{file.name} is ready, {(file.size / 1e6).toFixed(1)} MB.</p>
        {canShare && (
          <button type="button" className="primary wide" onClick={() => navigator.share({ files: [file] }).catch(() => {})}>Share</button>
        )}
        <button type="button" className={canShare ? 'wide' : 'primary wide'} onClick={() => saveToDisk(file)}>Download again</button>
        <button type="button" className="wide" onClick={resetExport}>New export</button>
      </>
    )
  }
  if (job.status === 'failed') {
    return (
      <>
        <p role="alert">{job.message}</p>
        <button type="button" className="wide" onClick={resetExport}>Back</button>
      </>
    )
  }
  return <Settings quality={quality} setQuality={setQuality} />
}

function Settings({ quality, setQuality }: { quality: Quality; setQuality: (quality: Quality) => void }) {
  const duration = useEditor((s) => totalDuration(s.clips))
  const fps = useEditor((s) => exportRate(s.clips, s.sources))
  const ratio = useEditor((s) => ASPECTS[s.aspect])
  const width = even(ratio >= 1 ? quality * ratio : quality)
  const height = even(ratio >= 1 ? quality : quality / ratio)
  const megabits = QUALITIES[quality] * (fps > 30 ? 1.5 : 1)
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
        MP4, {width} × {height}, {fps} fps
        <br />
        {formatTime(duration, false)} long, up to about {Math.max(1, Math.round((megabits * duration) / 8))} MB
      </p>
      <button
        type="button"
        className="primary wide"
        disabled={!duration}
        onClick={() => {
          pause()
          startExport(width, height, megabits * 1e6)
        }}
      >
        Export video
      </button>
      <button type="button" className="wide" onClick={() => saveFrame(width, height)}>Save this frame as a picture</button>
    </>
  )
}
