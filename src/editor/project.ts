import { analyse } from '../media/analysis'
import { mediaOf, openFile, UnreadableFile } from '../media/library'
import * as storage from '../media/storage'
import { previewFrame } from '../media/preview'
import { drawPicture } from './picture'
import { ASPECTS, edit, notify, showProject, useEditor, type Aspect } from './store'
import {
  freeTrack, isPixels, NO_FADE, PLAIN_FOOTAGE, PLAIN_FRAMING, totalDuration, visibleTime, withBlends, type AudioClip, type Clip, type PixelClip, type Source,
} from './timeline'

const COLORS = ['#74b8ee', '#f0c64a', '#f28a72', '#79cf9f', '#c3a1ee', '#ef93bd', '#a9cf5c', '#6fcfd0']

/** How long a photo stays on screen to begin with, in seconds. */
const PHOTO_LENGTH = 4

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

/** Open files. Videos and photos join the end of the bottom layer in order; sound goes below, at the playhead. */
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

  const pictures = opened.filter((s) => s.kind !== 'audio')
  const sounds = opened.filter((s) => s.kind === 'audio')
  const { clips, aspect, time } = useEditor.getState()

  const end = totalDuration(clips.filter((c) => c.track === 0))
  let start = end
  const added: Clip[] = pictures.map((source): PixelClip => {
    const duration = source.kind === 'image' ? PHOTO_LENGTH : source.duration
    const base = { id: crypto.randomUUID(), sourceId: source.id, track: 0, start, duration, ...NO_FADE, ...PLAIN_FRAMING }
    start += duration
    return source.kind === 'image' ? { ...base, kind: 'image' } : { ...base, ...PLAIN_FOOTAGE, kind: 'video' }
  })

  const pictureEnd = totalDuration([...clips.filter((c) => c.track >= 0), ...added])
  let shortened = false
  for (const source of sounds) {
    const at = time < pictureEnd - 0.1 ? time : 0
    // Music is usually longer than the video: stop it where the picture stops.
    const duration = pictureEnd - at > 0.1 ? Math.min(source.duration, pictureEnd - at) : source.duration
    shortened ||= duration < source.duration
    const track = freeTrack([...clips, ...added], at, duration, -1)
    const clip: AudioClip = { id: crypto.randomUUID(), kind: 'audio', duck: false, sourceId: source.id, track, start: at, duration, ...PLAIN_FOOTAGE, ...NO_FADE }
    added.push(clip)
  }

  const shape = pictures[0] && !clips.some(isPixels) ? nearestAspect(pictures[0].width / pictures[0].height) : aspect
  edit({ clips: [...clips, ...added], aspect: shape })
  useEditor.setState({ time: pictures.length ? end : added[0].start, selectedId: pictures.length ? null : added[0].id })
  if (shortened && !problems.length) notify('Sound trimmed to match the picture.')
}

/** Fill in what projects saved by an earlier version don't have. */
const upgrade = (clip: Clip): Clip =>
  ({ ...NO_FADE, ...(isPixels(clip) ? { turns: 0, flipped: false, blend: 0 } : {}), ...(clip.kind === 'audio' && { duck: false }), ...clip }) as Clip

export type { SavedProject } from '../media/storage'

/** Which project to open next time. Stored names keep the app's old name, so nothing saved is lost. */
const LAST = 'video-editor-project'
const usedIn = (project: storage.SavedProject) => project.clips.flatMap((c) => (c.kind === 'text' ? [] : [c.sourceId]))

/** Open the project that was open last time. */
export async function startProject() {
  try {
    const saved = await storage.listProjects()
    const last = saved.find((p) => p.id === localStorage.getItem(LAST)) ?? saved[0]
    if (last) await show(last)
    await forgetUnusedFiles()
  } catch (error) {
    if (error instanceof storage.OpenElsewhere) notify('Close the editor’s other tabs and reload this one. Until then nothing here is saved.')
    console.warn('Could not open the last project', error)
  }
  keepSaved()
}

/** Open a saved project, leaving out any file that can no longer be read. */
async function show(project: storage.SavedProject) {
  const used = new Set(usedIn(project))
  const found = await Promise.all(
    project.sources.filter((s) => used.has(s.id)).map(async (source) => {
      if (mediaOf(source.id)) return source
      try {
        const file = await storage.loadFile(source.id)
        if (!file) return null
        const opened = { ...(await openFile(source.id, file)), color: source.color }
        analyse(opened)
        return opened
      } catch {
        return null
      }
    }),
  )
  const sources = Object.fromEntries(found.filter((s) => s !== null).map((s) => [s.id, s]))
  const clips = project.clips.filter((c) => c.kind === 'text' || sources[c.sourceId]).map(upgrade)
  showProject({ projectId: project.id, name: project.name, aspect: project.aspect as Aspect, clips, sources })
  localStorage.setItem(LAST, project.id)
  if (clips.length < project.clips.length) notify('Some files couldn’t be reopened, so their clips were left out.')
}

async function forgetUnusedFiles() {
  const kept = new Set([...Object.keys(useEditor.getState().sources), ...(await storage.listProjects()).flatMap(usedIn)])
  await Promise.all((await storage.listFiles()).filter((id) => !kept.has(id)).map(storage.deleteFile))
}

/** Leaving or opening a project waits for files still being added to this one. */
function inTurn(action: () => Promise<void>) {
  adding = adding.then(action).catch((error) => {
    console.warn(error)
    notify('That didn’t work. Your projects are unchanged.')
  })
  return adding
}

/** Save the latest changes to what is open, or drop it if there is nothing in it. */
async function putAway() {
  const { clips, projectId } = useEditor.getState()
  if (clips.length) await saveChanges()
  else await storage.deleteProject(projectId)
}

const showNew = () => {
  const projectId = crypto.randomUUID()
  showProject({ projectId, name: 'Untitled', aspect: '16:9', clips: [], sources: {} })
  localStorage.setItem(LAST, projectId)
}

export const newProject = () =>
  inTurn(async () => {
    await putAway()
    showNew()
  })

export const openProject = (id: string) =>
  inTurn(async () => {
    if (id === useEditor.getState().projectId) return
    await putAway()
    const project = (await storage.listProjects()).find((p) => p.id === id)
    if (project) await show(project)
  })

export const deleteProject = (id: string) =>
  inTurn(async () => {
    if (id === useEditor.getState().projectId) {
      clearTimeout(timer)
      timer = undefined
      changed = false
      showNew()
    }
    await storage.deleteProject(id)
    await forgetUnusedFiles()
  })

/** Every project with something in it, the latest first. */
export async function listProjects() {
  await saveChanges()
  return (await storage.listProjects()).filter((p) => p.clips.length)
}

/** What is under the playhead, small. */
function poster({ clips, sources, aspect, time: playhead }: ReturnType<typeof useEditor.getState>) {
  if (!clips.length) return undefined
  const ratio = ASPECTS[aspect]
  const size = ratio > 1 ? { width: 160, height: Math.round(160 / ratio) } : { width: Math.round(160 * ratio), height: 160 }
  const canvas = Object.assign(document.createElement('canvas'), size)
  const time = visibleTime(clips, playhead)
  try {
    drawPicture(canvas.getContext('2d')!, withBlends(clips), sources, time, size, (clip) => previewFrame(clip, time))
    return canvas.toDataURL('image/jpeg', 0.7)
  } catch {
    return undefined // Never let the little picture get in the way of saving.
  }
}

let timer: ReturnType<typeof setTimeout> | undefined
let changed = false
const saveChanges = async () => void (changed && (await save()))

async function save() {
  clearTimeout(timer)
  timer = undefined
  const state = useEditor.getState()
  const { projectId: id, name, clips, aspect, sources } = state
  changed = false
  try {
    await storage.saveProject({ id, name, clips, aspect, sources: Object.values(sources), savedAt: Date.now(), poster: poster(state) })
  } catch (error) {
    changed = true
    throw error
  }
}

function keepSaved() {
  const saveQuietly = () => save().catch((error) => console.warn('Could not save', error))
  useEditor.subscribe((state, previous) => {
    const { projectId, name, clips, aspect, sources } = previous
    if (state.projectId !== projectId) return
    if (state.name === name && state.clips === clips && state.aspect === aspect && state.sources === sources) return
    changed = true
    timer ??= setTimeout(saveQuietly, 400)
  })
  document.addEventListener('visibilitychange', () => document.hidden && timer && saveQuietly())
}

const PICKER = 'media-files'
export const pickerId = PICKER
export const pickFiles = () => document.getElementById(PICKER)?.click()
