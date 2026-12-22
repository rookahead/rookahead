import { useRef } from 'react'
import { useRowEdges } from '../hooks/useRowEdges'
import { useFeed } from '../lib/feed'
import { titleOf } from '../lib/feedGame'
import { agoText } from '../lib/friends'
import type { BoardTheme } from '../lib/settings'
import { Face } from './DefaultFace'
import { Heart, MileBoard, PostTitle, restOf, wantPost } from './FeedPost'
import { Link } from './Link'
import { MiniBoard } from './MiniBoard'
import { Skel, SkelBoard } from './Skeleton'

const POSTS = 10

/** Home's row of the feed, under your Legendary moves, in the same cards. Nothing while there's nothing on it. */
export function FeedStrip({ active, theme }: { active: boolean; theme: BoardTheme }) {
  const { list } = useFeed('everyone', active)
  const posts = list ? list.posts.slice(0, POSTS) : []
  const row = useRef<HTMLUListElement>(null)
  const edges = useRowEdges(row, posts.length)
  if (list === false || (list && !posts.length)) return null
  const step = (dir: 1 | -1) => {
    const el = row.current
    const card = el?.querySelector('li')
    if (!el || !card) return
    const width = card.getBoundingClientRect().width + 12
    el.scrollBy({ left: dir * Math.max(width, Math.floor(el.clientWidth / width) * width), behavior: 'smooth' })
  }
  return (
    <section className="lstrip fd-strip" aria-labelledby="fd-strip-title">
      <header className="lstrip-head">
        <h2 id="fd-strip-title">Feed</h2>
        <Link to="/feed" className="link-btn see-all">
          All ›
        </Link>
      </header>
      <div className={`lstrip-view ${edges.className}`}>
        {!list ? (
          <ul className="lstrip-row skel-group" aria-busy aria-label="Loading the feed">
            {Array.from({ length: 3 }, (_, i) => (
              <li key={i}>
                <span className="lstrip-card">
                  <span className="lstrip-top">
                    <Skel w="36px" h="36px" className="lstrip-face" />
                    <span className="lstrip-who">
                      <Skel w="70%" h="13px" />
                      <Skel w="45%" h="11px" />
                    </span>
                  </span>
                  <Skel w="60%" h="26px" />
                  <SkelBoard />
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <ul className="lstrip-row" ref={row}>
            {posts.map((p) => {
              const at = p.kind === 'milestone' ? null : restOf(p)
              return (
                <li key={p.id}>
                  <Link to="/feed" className="lstrip-card fd-home" onClick={() => wantPost(p.id)}>
                    <span className="lstrip-top">
                      <span className="user-avatar lstrip-face">
                        <Face url={p.avatarUrl} name={p.username} />
                      </span>
                      <span className="lstrip-who">
                        <strong>{p.username}</strong>
                        <small>{agoText(p.at)}</small>
                      </span>
                      {p.likes > 0 && (
                        <span className={`fd-like ${p.liked ? 'on' : ''}`} aria-label={`${p.likes} ${p.likes === 1 ? 'like' : 'likes'}`}>
                          <Heart />
                          <span>{p.likes}</span>
                        </span>
                      )}
                    </span>
                    <span className="lstrip-move">
                      <PostTitle post={p} />
                    </span>
                    {at && p.game ? (
                      <MiniBoard fen={at.fen} orientation={p.game.orientation} theme={theme} lastMove={at.from && at.to ? [at.from, at.to] : undefined} label={titleOf(p)} />
                    ) : (
                      <MileBoard facts={p.facts} />
                    )}
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
        {edges.left && (
          <button className="lstrip-arrow left" onClick={() => step(-1)} aria-label="Newer posts">
            <svg viewBox="0 0 24 24" aria-hidden>
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>
        )}
        {edges.right && (
          <button className="lstrip-arrow right" onClick={() => step(1)} aria-label="Older posts">
            <svg viewBox="0 0 24 24" aria-hidden>
              <path d="M9 5l7 7-7 7" />
            </svg>
          </button>
        )}
      </div>
    </section>
  )
}
