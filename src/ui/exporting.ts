import { create } from 'zustand'
import { notify, useEditor } from '../editor/store'
import { exportFrame, exportRate, ExportProblem, exportVideo } from '../media/export'

/** The current export. Lives outside the panel, so closing the panel doesn't stop it. */
type State =
  | { status: 'idle' }
  | { status: 'running'; progress: number; cancel: () => void }
  | { status: 'done'; file: File }
  | { status: 'failed'; message: string }

export const useExport = create<{ job: State }>(() => ({ job: { status: 'idle' } }))
const setJob = (job: State) => useExport.setState({ job })
export const resetExport = () => setJob({ status: 'idle' })

export function saveToDisk(file: File) {
  const url = URL.createObjectURL(file)
  const link = Object.assign(document.createElement('a'), { href: url, download: file.name })
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

const fileName = (name: string, ending: string) => `${name.trim().replace(/[\\/:*?"<>|]+/g, '-') || 'video'}${ending}`

/** Save what is under the playhead as a picture. */
export async function saveFrame(width: number, height: number) {
  const { clips, sources, time, name } = useEditor.getState()
  try {
    const blob = await exportFrame(clips, sources, time, width, height)
    saveToDisk(new File([blob], fileName(name, `-${time.toFixed(2)}s.png`), { type: 'image/png' }))
  } catch (error) {
    console.error(error)
    notify('This frame couldn’t be saved.')
  }
}

export async function startExport(width: number, height: number, bitrate: number) {
  const { clips, sources, name } = useEditor.getState()
  const controller = new AbortController()
  const cancel = () => controller.abort()
  setJob({ status: 'running', progress: 0, cancel })
  // Phones stop working on the video if the screen turns off.
  const awake = await navigator.wakeLock?.request('screen').catch(() => null)
  const warn = (event: BeforeUnloadEvent) => event.preventDefault()
  window.addEventListener('beforeunload', warn)
  try {
    let shown = 0
    const blob = await exportVideo({
      clips, sources, width, height, bitrate, fps: exportRate(clips, sources), signal: controller.signal,
      onProgress: (fraction) => {
        const progress = Math.floor(fraction * 100)
        if (progress !== shown && !controller.signal.aborted) setJob({ status: 'running', progress: (shown = progress), cancel })
      },
    })
    const file = new File([blob], fileName(name, '.mp4'), { type: 'video/mp4' })
    setJob({ status: 'done', file })
    saveToDisk(file)
  } catch (error) {
    if (controller.signal.aborted) return resetExport()
    console.error(error)
    const message = error instanceof ExportProblem ? error.message : 'The export stopped unexpectedly. A smaller size may work.'
    setJob({ status: 'failed', message })
  } finally {
    window.removeEventListener('beforeunload', warn)
    awake?.release().catch(() => {})
  }
}
