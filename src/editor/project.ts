import { analyse } from '../media/analysis'
import { mediaOf, openFile, UnreadableFile } from '../media/library'
import * as storage from '../media/storage'
import { ASPECTS, edit, notify, useEditor, type Aspect } from './store'
import { totalDuration, type Source, type VideoClip } from './timeline'

const COLORS = ['#74b8ee', '#f0c64a', '#f28a72', '#79cf9f', '#c3a1ee', '#ef93bd', '#a9cf5c', '#6fcfd0']

const nearestAspect = (ratio: number) =>
  (Object.keys(ASPECTS) as Aspect[]).reduce((best, aspect) =>
    Math.abs(Math.log(ASPECTS[aspect] / ratio)) < Math.abs(Math.log(ASPECTS[best] / ratio)) ? aspect : best,
  )

/** The same file picked twice is one source, so it keeps one colour and is stored once. */
const alreadyOpen = (file: File) =>
  Object.values(useEditor.getState().sources).find((source) => {
    const known = mediaOf(source.id)?.file
    return known && known.name === file.name && known.size === file.size && known.lastModified === file.lastModified
  })

async function openSource(file: File): Promise<Source> {
  const known = alreadyOpen(file)
  if (known) return known
  const { sources } = useEditor.getState()
  const color = COLORS[Object.keys(sources).length % COLORS.length]
  const source = { ...(await openFile(crypto.randomUUID(), file)), color }
  useEditor.setState((s) => ({ sources: { ...s.sources, [source.id]: source } }))
  analyse(source)
  storage.saveFile(source.id, file).catch(() => notify(`There’s no room to remember ${file.name} after you close this tab.`))
  return source
}

let adding: Promise<unknown> = Promise.resolve()

/** Open files and put them at the end of the bottom layer, in the order given. */
export function addFiles(files: File[]) {
  if (files.length) adding = adding.then(() => addInOrder(files))
  return adding
}

async function addInOrder(files: File[]) {
  const problems: string[] = []
  const opened: Source[] = []
  for (const [i, file] of files.entries()) {
    useEditor.setState({ opening: files.length > 1 ? `Opening ${i + 1} of ${files.length}` : `Opening ${file.name}` })
    try {
      opened.push(await openSource(file))
    } catch (error) {
      problems.push(error instanceof UnreadableFile ? error.message : `${file.name} couldn’t be opened.`)
    }
  }
  useEditor.setState({ opening: null })
  if (problems.length) notify(problems.join(' '))
  if (!opened.length) return

  const { clips, aspect } = useEditor.getState()
  const first = totalDuration(clips.filter((c) => c.track === 0))
  let start = first
  const added = opened.map((source): VideoClip => {
    const clip: VideoClip = {
      id: crypto.randomUUID(), kind: 'video', sourceId: source.id, track: 0, start, duration: source.duration, offset: 0,
      speed: 1, volume: 1, muted: false, fit: 'fit', scale: 1, x: 0, y: 0,
    }
    start += source.duration
    return clip
  })
  edit({ clips: [...clips, ...added], aspect: clips.length ? aspect : nearestAspect(opened[0].width / opened[0].height) })
  useEditor.setState({ time: first, selectedId: null })
}

/** Bring back the last project, leaving out any file that can no longer be read. */
export async function restoreProject() {
  try {
    const saved = await storage.loadProject()
    if (saved) {
      const used = new Set(saved.clips.map((c) => (c.kind === 'video' ? c.sourceId : '')))
      const found = await Promise.all(
        saved.sources.filter((s) => used.has(s.id)).map(async (source) => {
          try {
            const file = await storage.loadFile(source.id)
            return file ? { ...(await openFile(source.id, file)), color: source.color } : null
          } catch {
            return null
          }
        }),
      )
      const sources = Object.fromEntries(found.filter((s) => s !== null).map((s) => [s.id, s]))
      const clips = saved.clips.filter((c) => c.kind === 'text' || sources[c.sourceId])
      useEditor.setState({ name: saved.name, aspect: saved.aspect as Aspect, clips, sources })
      Object.values(sources).forEach(analyse)
      if (clips.length < saved.clips.length) notify('Some videos couldn’t be reopened, so their clips were left out.')
      const stale = (await storage.listFiles()).filter((id) => !sources[id])
      await Promise.all(stale.map(storage.deleteFile))
    }
  } catch (error) {
    console.warn('Could not restore the last project', error)
  }
  keepSaved()
}

function keepSaved() {
  let timer: ReturnType<typeof setTimeout> | undefined
  const save = () => {
    clearTimeout(timer)
    timer = undefined
    const { name, clips, aspect, sources } = useEditor.getState()
    storage.saveProject({ name, clips, aspect, sources: Object.values(sources) }).catch((error) => console.warn('Could not save', error))
  }
  useEditor.subscribe((state, previous) => {
    const { name, clips, aspect, sources } = previous
    if (state.name === name && state.clips === clips && state.aspect === aspect && state.sources === sources) return
    timer ??= setTimeout(save, 400)
  })
  document.addEventListener('visibilitychange', () => document.hidden && timer && save())
}

const PICKER = 'video-files'
export const pickerId = PICKER
export const pickFiles = () => document.getElementById(PICKER)?.click()
