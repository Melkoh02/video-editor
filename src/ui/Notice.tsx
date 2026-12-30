import { X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { notify, useEditor } from '../editor/store'
import { usePresence } from './usePresence'

/** One short message at a time, over the picture. */
export function Notice() {
  const opening = useEditor((s) => s.opening)
  const notice = useEditor((s) => s.notice)
  const { mounted, closing } = usePresence(!!notice)
  // What it said, while it leaves.
  const [said, setSaid] = useState(notice)
  if (notice && notice !== said) setSaid(notice)
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => notify(null), 4000 + notice.length * 50)
    return () => clearTimeout(timer)
  }, [notice])
  return (
    <div className="notice" role="status">
      {opening && <p className="busy">{opening}</p>}
      {mounted && <p key={said} data-closing={closing}>{said}<button type="button" aria-label="Dismiss" onClick={() => notify(null)}><X /></button></p>}
    </div>
  )
}
