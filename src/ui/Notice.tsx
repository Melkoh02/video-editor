import { X } from 'lucide-react'
import { useEffect } from 'react'
import { notify, useEditor } from '../editor/store'

/** One short message at a time, over the picture. */
export function Notice() {
  const opening = useEditor((s) => s.opening)
  const notice = useEditor((s) => s.notice)
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => notify(null), 4000 + notice.length * 50)
    return () => clearTimeout(timer)
  }, [notice])
  return (
    <div className="notice" role="status">
      {opening && <p>{opening}</p>}
      {notice && (
        <p>
          {notice}
          <button type="button" aria-label="Dismiss" onClick={() => notify(null)}><X /></button>
        </p>
      )}
    </div>
  )
}
