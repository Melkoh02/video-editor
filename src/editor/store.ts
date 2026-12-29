import { create } from 'zustand'
import * as timeline from './timeline'
import type { AudioClip, Clip, ImageClip, Source, TextClip, VideoClip } from './timeline'

export const ASPECTS = { '16:9': 16 / 9, '9:16': 9 / 16, '1:1': 1, '4:5': 4 / 5 }
export type Aspect = keyof typeof ASPECTS

export const FRAME = 1 / 30
export const MAX_ZOOM = 200

/** What undo restores. */
type Doc = { clips: Clip[]; aspect: Aspect }

type State = Doc & {
  projectId: string
  name: string
  sources: Record<string, Source>
  selectedId: string | null
  time: number
  playing: boolean
  /** Pixels per second, or null to fit everything in view. */
  zoom: number | null
  past: Doc[]
  future: Doc[]
  /** Consecutive edits with the same key (one drag, one slider) undo as one. */
  editKey: string | null
  /** What is being opened, while files load. */
  opening: string | null
  notice: string | null
}

export const useEditor = create<State>(() => ({
  projectId: crypto.randomUUID(),
  name: 'Untitled',
  sources: {},
  clips: [],
  aspect: '16:9',
  selectedId: null,
  time: 0,
  playing: false,
  zoom: null,
  past: [],
  future: [],
  editKey: null,
  opening: null,
  notice: null,
}))

const { getState: get, setState: set } = useEditor
const newId = () => crypto.randomUUID()
const docOf = ({ clips, aspect }: State): Doc => ({ clips, aspect })

export function edit(change: Partial<Doc>, key: string | null = null) {
  const state = get()
  const continues = key !== null && key === state.editKey
  set({
    ...change,
    past: continues ? state.past : [...state.past, docOf(state)].slice(-100),
    future: [],
    editKey: key,
  })
}

/** End a drag: tidy up without adding another undo step. */
export function finishDrag() {
  set((s) => ({ clips: timeline.dropEmptyTracks(s.clips), editKey: null }))
}

function travel(from: 'past' | 'future', to: 'past' | 'future') {
  const state = get()
  const doc = state[from].at(-1)
  if (!doc) return
  set({
    ...doc,
    [from]: state[from].slice(0, -1),
    [to]: [...state[to], docOf(state)],
    editKey: null,
    selectedId: doc.clips.some((c) => c.id === state.selectedId) ? state.selectedId : null,
    time: Math.min(state.time, timeline.totalDuration(doc.clips)),
  })
}
export const undo = () => travel('past', 'future')
export const redo = () => travel('future', 'past')

export const select = (selectedId: string | null) => set({ selectedId })
export const setZoom = (zoom: number | null) => set({ zoom })
export const setAspect = (aspect: Aspect) => edit({ aspect })
export const rename = (name: string) => set({ name })
export const notify = (notice: string | null) => set({ notice })

/** Show another project, with a fresh undo history. */
export function showProject(project: Doc & Pick<State, 'projectId' | 'name' | 'sources'>) {
  set({ ...project, selectedId: null, time: 0, playing: false, zoom: null, past: [], future: [], editKey: null, notice: null })
}

export function seek(time: number) {
  set((s) => ({ time: Math.min(Math.max(0, time), timeline.totalDuration(s.clips)) }))
}

export function togglePlay() {
  const { playing, time, clips } = get()
  const end = timeline.totalDuration(clips)
  if (!end) return
  set({ playing: !playing, time: !playing && time >= end - FRAME ? 0 : time })
}
export const pause = () => set({ playing: false })

export function addText() {
  const { clips, time } = get()
  const duration = 3
  const from = clips.some(timeline.isPixels) ? 1 : 0
  const clip: TextClip = {
    id: newId(), kind: 'text', text: 'Your text', track: timeline.freeTrack(clips, time, duration, from),
    start: time, duration, x: 0, y: 0, size: 0.12, color: '#ffffff', plate: false, ...timeline.NO_FADE,
  }
  edit({ clips: [...clips, clip] })
  select(clip.id)
}

export function split() {
  const { clips, selectedId, time } = get()
  const target = timeline.splitTarget(clips, selectedId, time)
  if (!target) return
  const id = newId()
  edit({ clips: timeline.splitClip(clips, target.id, time, id) })
  select(id)
}

/** Cut away everything before, or after, the playhead. */
export function trimToPlayhead(edge: 'start' | 'end') {
  const { clips, selectedId, time } = get()
  const target = timeline.splitTarget(clips, selectedId, time)
  if (!target) return
  edit({ clips: timeline.trimClip(clips, target.id, edge, time) })
  select(target.id)
}

export function separateSound(id: string) {
  const sound = newId()
  edit({ clips: timeline.separateSound(get().clips, id, sound) })
  select(sound)
}

export function duplicate() {
  const { clips, selectedId } = get()
  if (!selectedId) return
  const id = newId()
  edit({ clips: timeline.duplicateClip(clips, selectedId, id) })
  select(id)
}

export function remove({ ripple = false } = {}) {
  const { clips, selectedId } = get()
  if (!selectedId) return
  const rest = ripple ? timeline.rippleDelete(clips, selectedId) : clips.filter((c) => c.id !== selectedId)
  edit({ clips: timeline.dropEmptyTracks(rest) })
  select(null)
  seek(get().time)
}

export function closeGap(gap: timeline.Gap) {
  edit({ clips: timeline.closeGap(get().clips, gap) })
  seek(get().time)
}

export function setSpeed(id: string, speed: number) {
  edit({ clips: timeline.setSpeed(get().clips, id, speed) }, `speed:${id}`)
}

export function setFade(id: string, kind: 'fadeIn' | 'fadeOut' | 'blend', seconds: number) {
  edit({ clips: timeline.setFade(get().clips, id, kind, seconds) }, `${kind}:${id}`)
}

type AnyChange = Partial<VideoClip> | Partial<AudioClip> | Partial<ImageClip> | Partial<TextClip>

/** Change a clip's settings. Changes with the same key in a row undo as one. */
export function update(id: string, change: AnyChange, key: string) {
  const clips = get().clips.map((c) => (c.id === id ? ({ ...c, ...change } as Clip) : c))
  edit({ clips }, `${key}:${id}`)
}

export const useSelected = () => useEditor((s) => s.clips.find((c) => c.id === s.selectedId))
