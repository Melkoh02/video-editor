import { Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { deleteProject, listProjects, newProject, openProject, type SavedProject } from '../editor/project'
import { useEditor } from '../editor/store'
import { totalDuration } from '../editor/timeline'
import { formatTime } from './format'

function formatDay(time: number) {
  if (!time) return ''
  const day = new Date(time)
  const now = new Date()
  if (day.toDateString() === now.toDateString()) return 'today'
  const sameYear = day.getFullYear() === now.getFullYear()
  return day.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: sameYear ? undefined : 'numeric' })
}

/** The saved projects, to open, start or delete. */
export function Projects({ close }: { close: () => void }) {
  const [projects, setProjects] = useState<SavedProject[] | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const current = useEditor((s) => s.projectId)
  const empty = useEditor((s) => s.clips.length === 0)

  const refresh = () => listProjects().then(setProjects, () => setProjects([]))
  useEffect(() => {
    refresh()
  }, [])

  return (
    <>
      <button type="button" className="wide" disabled={empty} onClick={() => { newProject(); close() }}>
        <Plus />New project
      </button>
      {projects?.length === 0 && <p>Your projects will be listed here. They are kept in this browser.</p>}
      {!!projects?.length && (
        <ul className="projects-list">
          {projects.map((project) => {
            const about = [formatTime(totalDuration(project.clips), false), formatDay(project.savedAt)].filter(Boolean).join(', ')
            if (deleting === project.id) {
              return (
                <li key={project.id} className="deleting">
                  <span>Delete “{project.name}” for good?</span>
                  <button type="button" autoFocus onClick={() => setDeleting(null)}>Keep</button>
                  <button type="button" onClick={() => deleteProject(project.id).then(refresh).then(() => setDeleting(null))}>Delete</button>
                </li>
              )
            }
            return (
              <li key={project.id}>
                <button type="button" aria-current={project.id === current} onClick={() => { openProject(project.id); close() }}>
                  <i>{project.poster && <img src={project.poster} alt="" />}</i>
                  <span><b>{project.name || 'Untitled'}</b>{about}</span>
                </button>
                <button type="button" aria-label={`Delete ${project.name}`} title="Delete" onClick={() => setDeleting(project.id)}><Trash2 /></button>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
