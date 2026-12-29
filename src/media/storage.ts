import type { Clip, Source } from '../editor/timeline'

/** Keeps the project and its files in this browser, so closing the tab loses nothing. */

export type SavedProject = { name: string; clips: Clip[]; aspect: string; sources: Source[] }

let database: Promise<IDBDatabase> | null = null

function open(): Promise<IDBDatabase> {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('video-editor', 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('project')
      request.result.createObjectStore('files')
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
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

export const saveProject = (project: SavedProject) => run('project', 'readwrite', (s) => s.put(project, 'current'))
export const loadProject = () => run<SavedProject | undefined>('project', 'readonly', (s) => s.get('current'))
export const saveFile = (id: string, file: File) => run('files', 'readwrite', (s) => s.put(file, id))
export const loadFile = (id: string) => run<File | undefined>('files', 'readonly', (s) => s.get(id))
export const deleteFile = (id: string) => run('files', 'readwrite', (s) => s.delete(id))
export const listFiles = async () => (await run('files', 'readonly', (s) => s.getAllKeys())) as string[]
