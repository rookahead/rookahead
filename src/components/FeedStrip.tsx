import { useRef } from 'react'
import { useRowEdges } from '../hooks/useRowEdges'
import { useFeed } from '../lib/feed'
import { titleOf } from '../lib/feedGame'
import { agoText } from '../lib/friends'
import type { BoardTheme } from '../lib/settings'
import { Face } from './DefaultFace'
import { Like, MileBoard, MovingBoard, PostTitle, wantPost } from './FeedPost'
import { Link } from './Link'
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
            {posts.map((p) => (
              <li key={p.id} className="lstrip-card fd-home">
                {/* All of the card but its heart opens the post. */}
                <Link to="/feed" className="fd-open" onClick={() => wantPost(p.id)} aria-label={`${p.username}: ${titleOf(p)}`} />
                <span className="lstrip-top">
                  <span className="user-avatar lstrip-face">
                    <Face url={p.avatarUrl} name={p.username} />
                  </span>
                  <span className="lstrip-who">
                    <strong>{p.username}</strong>
                    <small>{agoText(p.at)}</small>
                  </span>
                  <Like post={p} />
                </span>
                <span className="lstrip-move">
                  <PostTitle post={p} />
                </span>
                {p.game ? <MovingBoard game={p.game} part={p} theme={theme} /> : <MileBoard facts={p.facts} />}
              </li>
            ))}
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
