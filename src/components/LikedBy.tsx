import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { askLikers, type Liker, type Post } from '../lib/feed'
import { profilePath } from '../lib/publicProfile'
import { Face } from './DefaultFace'
import { Link } from './Link'

const WIDTH = 230

/** The faces of the latest who liked a post, yours first; pressed, everyone who did. Nothing until somebody has. */
export function LikedBy({ post }: { post: Post }) {
  const button = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  // Over the faces, growing upwards as the rest come.
  const [at, setAt] = useState<{ bottom: number; left: number } | null>(null)
  const [all, setAll] = useState<Liker[] | null>(null)
  const open = !!at
  const { id, likes } = post
  useEffect(() => {
    if (!open) return
    let live = true
    void askLikers(id).then((l) => live && l && setAll(l))
    return () => {
      live = false
    }
  }, [open, id, likes])
  useEffect(() => {
    if (!open) return
    const close = () => setAt(null)
    const onDown = (e: PointerEvent) => !list.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node) && close()
    const onScroll = (e: Event) => e.target !== list.current && close()
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      close()
      button.current?.focus()
    }
    document.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', close)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', close)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [open])
  if (!post.who.length) return null
  const toggle = () => {
    const r = button.current!.getBoundingClientRect()
    setAt(at ? null : { bottom: Math.round(window.innerHeight - r.top + 6), left: Math.round(Math.max(8, r.right - WIDTH)) })
  }
  const shown = all ?? post.who
  const rest = post.likes - shown.length
  return (
    <>
      <button ref={button} className="fd-faces" onClick={toggle} aria-haspopup="dialog" aria-expanded={open} aria-label="Who liked it">
        {post.who.map((p) => (
          <span key={p.username} className="user-avatar">
            <Face url={p.avatarUrl} name={p.username} />
          </span>
        ))}
      </button>
      {at &&
        createPortal(
          <div ref={list} className="gear-menu fd-likers" style={{ ...at, width: WIDTH }} role="dialog" aria-label="Liked by">
            <h3>Liked by</h3>
            {shown.map((p) => (
              <Link key={p.username} to={profilePath(p.username)} className="gear-menu-row" onClick={() => setAt(null)}>
                <span className="user-avatar">
                  <Face url={p.avatarUrl} name={p.username} />
                </span>
                <span>{p.username}</span>
              </Link>
            ))}
            {rest > 0 && <p>and {rest} more</p>}
          </div>,
          document.body,
        )}
    </>
  )
}
