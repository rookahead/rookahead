import { useRef } from 'react'
import { useRowEdges } from '../hooks/useRowEdges'
import { useFeed } from '../lib/feed'
import { medalsOf, positionsOf, titleOf } from '../lib/feedGame'
import { agoText } from '../lib/friends'
import type { BoardTheme } from '../lib/settings'
import { Face } from './DefaultFace'
import { Like, MileBoard, MovingBoard, PostTitle, RewindBoard, wantPost } from './FeedPost'
import { LikedBy } from './LikedBy'
import { Link } from './Link'
import { MedalStack } from './MedalIcon'
import { Skel, SkelBoard } from './Skeleton'

const POSTS = 10

/** Comments are still to come: until then their bubble is part of the card, which opens the post. */
const Comments = () => (
  <svg className="fd-say-icon" viewBox="0 0 24 24" aria-hidden>
    <path d="M5 4h14a2.2 2.2 0 0 1 2.2 2.2v8.6A2.2 2.2 0 0 1 19 17h-6.6l-4.9 3.9V17H5a2.2 2.2 0 0 1-2.2-2.2V6.2A2.2 2.2 0 0 1 5 4zM7.5 8.8h9M7.5 12.4h5.6" />
  </svg>
)

/** Home's row of the feed: a card a post, each board playing its moves, with its game's medals. Nothing while there's nothing on it. */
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
                    <Skel w="36px" h="36px" className="lstrip-face skel-round" />
                    <span className="lstrip-who">
                      <Skel w="70%" h="13px" />
                      <Skel w="45%" h="11px" />
                    </span>
                  </span>
                  <Skel w="60%" h="26px" />
                  <SkelBoard />
                  <Skel w="40%" h="24px" />
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <ul className="lstrip-row" ref={row}>
            {posts.map((p) => (
              <li key={p.id} className="lstrip-card fd-home">
                {/* All of the card but its heart and faces opens the post. */}
                <Link to="/feed" className="fd-open" onClick={() => wantPost(p.id)} aria-label={`${p.username}: ${titleOf(p)}`} />
                <span className="lstrip-top">
                  <span className="user-avatar lstrip-face">
                    <Face url={p.avatarUrl} name={p.username} />
                  </span>
                  <span className="lstrip-who">
                    <strong>{p.username}</strong>
                    <small>{agoText(p.at)}</small>
                  </span>
                  <MedalStack medals={medalsOf(p.game)} size={26} />
                </span>
                <span className="lstrip-move">{p.kind === 'legendary' && !p.title ? positionsOf(p.game)[p.ply!].label : <PostTitle post={p} />}</span>
                {p.game ? <MovingBoard game={p.game} part={p} theme={theme} arrow /> : p.kind === 'rewind' ? <RewindBoard card={p.card} /> : <MileBoard facts={p.facts} />}
                <span className="fd-foot">
                  <Like post={p} quiet />
                  <Comments />
                  <LikedBy post={p} />
                </span>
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
