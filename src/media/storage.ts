import type { Clip, Source } from '../editor/timeline'

/** Keeps projects and their files in this browser, so closing the tab loses nothing. */

export type SavedProject = {
  id: string
  name: string
  clips: Clip[]
  aspect: string
  sources: Source[]
  savedAt: number
  /** A small picture for the project list, as a data URL. */
  poster?: string
}

export class OpenElsewhere extends Error {}

let database: Promise<IDBDatabase> | null = null

function open(): Promise<IDBDatabase> {
  database ??= new Promise((resolve, reject) => {
    // Version 1 kept a single project and deletes files it doesn't know. The new
    // number stops an old copy of the app from opening what version 2 holds.
    const request = indexedDB.open('video-editor', 2)
    request.onupgradeneeded = (event) => {
      if (event.oldVersion > 0) return
      request.result.createObjectStore('project')
      request.result.createObjectStore('files')
    }
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close()
      resolve(request.result)
    }
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new OpenElsewhere())
  })
  return database
}

async function run<T>(store: 'project' | 'files', mode: IDBTransactionMode, action: (s: IDBObjectStore) => IDBRequest<T>) {
  const db = await open()
  return new Promise<T>((resolve, reject) => {
    const transaction = db.transaction(store, mode)
    const request = action(transaction.objectStore(store))
    transaction.oncomplete = () => resolve(request.result)
    transaction.onabort = () => reject(transaction.error)
    transaction.onerror = () => reject(transaction.error)
  })
}

export const saveProject = (project: SavedProject) => run('project', 'readwrite', (s) => s.put(project, project.id))
export const deleteProject = (id: string) => run('project', 'readwrite', (s) => s.delete(id))

/** Every saved project, newest first. */
export async function listProjects(): Promise<SavedProject[]> {
  const saved = await run<Partial<SavedProject>[]>('project', 'readonly', (s) => s.getAll())
  // The one project version 1 kept is stored as "current", without an id or a date.
  return saved.map((p) => ({ id: 'current', savedAt: 0, ...p }) as SavedProject).sort((a, b) => b.savedAt - a.savedAt)
}

export const saveFile = (id: string, file: File) => run('files', 'readwrite', (s) => s.put(file, id))
export const loadFile = (id: string) => run<File | undefined>('files', 'readonly', (s) => s.get(id))
export const deleteFile = (id: string) => run('files', 'readwrite', (s) => s.delete(id))
export const listFiles = async () => (await run('files', 'readonly', (s) => s.getAllKeys())) as string[]
