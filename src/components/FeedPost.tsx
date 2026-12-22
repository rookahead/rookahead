import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { openAccountPage, useAccount } from '../lib/account'
import { dropPost, likePost, type Post, type PostKind } from '../lib/feed'
import { headline, momentsOf, opponentOf, positionsOf, tilesOf, type Moment, type Position } from '../lib/feedGame'
import { agoText } from '../lib/friends'
import { exportPgn } from '../lib/pgn'
import { askLevel } from '../lib/playStore'
import { profilePath } from '../lib/publicProfile'
import { navigate } from '../lib/router'
import { writeSession } from '../lib/session'
import type { BoardTheme } from '../lib/settings'
import { fromSharedGame, type SharedGame } from '../lib/share'
import { mainline } from '../lib/tree'
import { ClassIcon } from './ClassIcon'
import { ConfirmDialog } from './ConfirmDialog'
import { Face } from './DefaultFace'
import { Link } from './Link'
import { MiniBoard } from './MiniBoard'
import { ResultMark } from './ResultMark'
import { COACH_HEAD } from './RookCoach'
import { Skel, SkelBoard } from './Skeleton'
import '../feed.css'

// A post on the feed: its board, and beside it (under it on a phone) who shared it, what it is and the facts. A
// Legendary move waits to be shown; a game plays its big moments by itself while it's on screen.

const HEART = 'M12 20s-7-4.4-8.9-8.8C1.7 8 3.6 4.5 7 4.5c2 0 3.5 1.1 5 2.8 1.5-1.7 3-2.8 5-2.8 3.4 0 5.3 3.5 3.9 6.7C19 15.6 12 20 12 20z'

export const Heart = () => (
  <svg viewBox="0 0 24 24" aria-hidden>
    <path d={HEART} />
  </svg>
)

/** Cassie, beaten: X eyes, and her head tipped. */
const CassieOut = () => (
  <svg className="fd-cassie" viewBox="6 4 108 112" aria-hidden>
    <g transform="rotate(-6 60 60)">
      <path d={COACH_HEAD} />
      <path className="x" d="M37 44L53 60M53 44L37 60M67 44L83 60M83 44L67 60" />
    </g>
  </svg>
)

const MARK: Record<PostKind, ReactNode> = {
  legendary: (
    <span className="fd-mark" aria-hidden>
      <ClassIcon cls="brilliant" size={28} />
    </span>
  ),
  cassie: <CassieOut />,
  game: <ResultMark result="win" />,
}

/** What it is, after its mark. */
export const PostTitle = ({ kind, game }: { kind: PostKind; game: SharedGame }) => (
  <>
    {MARK[kind]}
    {headline(kind, game)}
  </>
)

const moveOf = (p: Position): [string, string] | undefined => (p.from && p.to ? [p.from, p.to] : undefined)

/** The position a post is known by before it plays anything: a Legendary move's, before it's made; else the game's last. */
export const restOf = (post: Pick<Post, 'kind' | 'ply' | 'game'>): Position => {
  const all = positionsOf(post.game)
  return post.kind === 'legendary' ? all[post.ply! - 1] : all[all.length - 1]
}

const FIRST_MS = 700
const MOVE_MS = 950
const HOLD_MS = 1900

const PLAY = <path d="M8 5.2v13.6a1 1 0 0 0 1.5.86l11-6.8a1 1 0 0 0 0-1.72l-11-6.8A1 1 0 0 0 8 5.2Z" />
const PAUSE = (
  <>
    <rect x="6" y="5" width="4.2" height="14" rx="1.5" />
    <rect x="13.8" y="5" width="4.2" height="14" rx="1.5" />
  </>
)

/** A game's big moments, one after another: a few moves up to each, then its verdict. It stops on the last. */
function GameBoard({ post, theme }: { post: Post; theme: BoardTheme }) {
  const all = positionsOf(post.game)
  const moments = useMemo(() => momentsOf(post.game), [post.game])
  // Where it is: null until it first plays. `play` counts the moves made, for the board to slide each.
  const [at, setAt] = useState<{ seg: number; ply: number; play: number } | null>(null)
  const [on, setOn] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  // Paused by hand: it stays paused.
  const held = useRef(false)
  const now: Moment | undefined = at ? moments[at.seg] : undefined
  const over = !!at && at.seg === moments.length - 1 && at.ply === now!.to
  const finished = useRef(false)
  useEffect(() => {
    finished.current = over
    if (over) setOn(false)
  }, [over])

  useEffect(() => {
    if (!on) return
    if (!at) return setAt({ seg: 0, ply: moments[0].from, play: 0 })
    const m = moments[at.seg]
    const ended = at.ply === m.to
    if (ended && at.seg === moments.length - 1) return
    const t = setTimeout(
      () => setAt(ended ? { seg: at.seg + 1, ply: moments[at.seg + 1].from, play: 0 } : { ...at, ply: at.ply + 1, play: at.play + 1 }),
      ended ? HOLD_MS : at.play ? MOVE_MS : FIRST_MS,
    )
    return () => clearTimeout(t)
  }, [on, at, moments])

  // By itself while most of its board is on screen; not for anyone who'd rather things kept still.
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const watch = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) setOn(false)
        else if (!held.current && !finished.current) setOn(true)
      },
      { threshold: 0.8 },
    )
    watch.observe(box.current!)
    return () => watch.disconnect()
  }, [])

  const toggle = () => {
    held.current = on
    if (over) setAt({ seg: 0, ply: moments[0].from, play: 0 })
    setOn(!on)
  }
  const jump = (seg: number) => {
    held.current = false
    setAt({ seg, ply: moments[seg].from, play: 0 })
    setOn(true)
  }
  const p = all[at?.ply ?? all.length - 1]
  const filled = (i: number) => (!at || i > at.seg ? 0 : i < at.seg ? 1 : (at.ply - now!.from) / Math.max(1, now!.to - now!.from))
  return (
    <>
      <div ref={box}>
        <MiniBoard fen={p.fen} orientation={post.game.orientation} theme={theme} lastMove={moveOf(p)} grade={at && at.ply === now!.to ? now!.grade : undefined} play={at?.play ?? 0} captured={p.captured} label={p.label ? `After ${p.label}` : 'The start'} />
      </div>
      <div className="fd-bar">
        <button className="fd-pause" onClick={toggle} aria-label={on ? 'Pause' : 'Play'}>
          <svg viewBox="0 0 24 24" aria-hidden>
            {on ? PAUSE : PLAY}
          </svg>
        </button>
        {moments.map((m, i) => (
          <button key={m.to} className="fd-seg" onClick={() => jump(i)} aria-label={`Moment ${i + 1}: ${all[m.to].label}`}>
            {/* A part just begun is empty at once, rather than running back. */}
            <i style={{ width: `${100 * filled(i)}%`, transition: filled(i) ? undefined : 'none' }} />
          </button>
        ))}
      </div>
    </>
  )
}

/** Its game, opened as Game review with the review it came with. */
function openReview(post: Post) {
  const { tree, headers, orientation, evals } = fromSharedGame(post.game)
  writeSession({ pgn: exportPgn(mainline(tree), headers, { clocks: false }), orientation, currentPly: 0, evals, classes: post.game.review?.classes, replay: true })
}

/** The dots at its corner: taking down your own, or reporting somebody else's. */
function PostMenu({ post }: { post: Post }) {
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState<{ top: number; right: number } | null>(null)
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState(false)
  useEffect(() => {
    if (!at) return
    menu.current?.querySelector('button')?.focus({ preventScroll: true })
    const close = () => setAt(null)
    const onDown = (e: PointerEvent) => !menu.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node) && close()
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      close()
      button.current?.focus()
    }
    document.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', close)
    window.addEventListener('scroll', close, true)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', close)
      window.removeEventListener('scroll', close, true)
    }
  }, [at])
  const toggle = () => {
    const r = button.current!.getBoundingClientRect()
    setAt(at ? null : { top: Math.round(r.bottom + 4), right: Math.round(window.innerWidth - r.right) })
  }
  const word = post.mine ? 'Delete' : 'Report'
  return (
    <>
      <button ref={button} className="fd-more" onClick={toggle} aria-haspopup="menu" aria-expanded={!!at} aria-label="More">
        <svg viewBox="0 0 24 24" aria-hidden>
          <circle cx="5" cy="12" r="2" />
          <circle cx="12" cy="12" r="2" />
          <circle cx="19" cy="12" r="2" />
        </svg>
      </button>
      {at &&
        createPortal(
          <div ref={menu} className="gear-menu fd-menu" style={at} role="menu" aria-label="More">
            <button
              className="gear-menu-row"
              role="menuitem"
              onClick={() => {
                setAt(null)
                setError(false)
                setAsking(true)
              }}
            >
              {word}
            </button>
          </div>,
          document.body,
        )}
      {asking && (
        <ConfirmDialog title={`${word} this post?`} confirm={word} danger onConfirm={() => void dropPost(post).then((done) => setError(!done))} onClose={() => setAsking(false)}>
          <p>{post.mine ? 'It leaves the feed, with its likes.' : 'We’ll look at it, and you won’t see it again.'}</p>
        </ConfirmDialog>
      )}
      {error && (
        <small className="bad fd-error" role="alert">
          That didn’t go. Try again.
        </small>
      )}
    </>
  )
}

export function FeedPost({ post, theme, arrived, onOpenAnalysis }: { post: Post; theme: BoardTheme; /** Just shared: it comes in. */ arrived: boolean; onOpenAnalysis: () => void }) {
  const guest = useAccount().status === 'guest'
  // A Legendary move's: how many times it's been shown.
  const [shown, setShown] = useState(0)
  const show = () => setShown((n) => n + 1)
  const { kind, game } = post
  const rest = restOf(post)
  const move = kind === 'legendary' ? positionsOf(game)[post.ply!] : null
  const p = move && shown ? move : rest
  const white = rest.fen.split(' ')[1] === 'w'
  const them = kind === 'game' ? opponentOf(game) : null
  const tiles = tilesOf(post)
  return (
    <article className={`home-card fd-post ${kind} ${arrived ? 'new' : ''}`} data-post={post.id} aria-label={`${post.username}: ${headline(kind, game)}`}>
      <div className={`fd-board ${move ? 'hides' : ''}`} onClick={move ? show : undefined}>
        {kind === 'game' ? (
          <GameBoard post={post} theme={theme} />
        ) : (
          <MiniBoard fen={p.fen} orientation={game.orientation} theme={theme} lastMove={moveOf(p)} grade={move && shown ? 'brilliant' : undefined} play={shown} captured={move && shown ? move.captured : undefined} label={move && !shown ? `${white ? 'White' : 'Black'} to move` : `After ${p.label}`} />
        )}
      </div>
      <header className="fd-who">
        <Link to={profilePath(post.username)} className="fd-by">
          <span className="user-avatar fd-face" aria-hidden>
            <Face url={post.avatarUrl} name={post.username} />
          </span>
          <span className="person-text">
            <strong>{post.username}</strong>
            <small>{agoText(post.at)}</small>
          </span>
        </Link>
        {!guest && <PostMenu post={post} />}
      </header>
      <div className="fd-words">
        <h2>
          <PostTitle kind={kind} game={game} />
        </h2>
        {post.say && <p className="fd-say">{post.say}</p>}
        {move &&
          (shown ? (
            <p className="fd-fact">
              <b>{move.label}</b>
            </p>
          ) : (
            <p className="fd-fact">
              <i className={`fd-turn ${white ? 'w' : 'b'}`} aria-hidden />
              {white ? 'White' : 'Black'} to move
            </p>
          ))}
        {them && (
          <p className="fd-fact">
            vs {them.name} {them.rating && <small>({them.rating})</small>}
          </p>
        )}
        {tiles.length > 0 && (
          <ul className={`fd-tiles ${tiles.some(([v]) => v.length > 10) ? 'long' : ''}`}>
            {tiles.map(([value, label]) => (
              <li key={label}>
                <b>{value}</b>
                <small>{label}</small>
              </li>
            ))}
          </ul>
        )}
      </div>
      <footer className="fd-acts">
        {move ? (
          <button className="btn line-btn" onClick={show}>
            {shown ? 'Play it again' : 'Show the move'}
          </button>
        ) : kind === 'cassie' ? (
          <button
            className="btn line-btn"
            onClick={() => {
              if (post.facts.level) askLevel(post.facts.level)
              navigate('/play/computer')
            }}
          >
            {post.facts.level ? `Play level ${post.facts.level}` : 'Play Cassie'}
          </button>
        ) : (
          <button
            className="btn line-btn"
            onClick={() => {
              openReview(post)
              onOpenAnalysis()
            }}
          >
            Open the review
          </button>
        )}
        <button className={`fd-like ${post.liked ? 'on' : ''}`} onClick={() => (guest ? openAccountPage('signup') : void likePost(post))} aria-label="Like" aria-pressed={post.liked}>
          <Heart />
          <span>{post.likes || ''}</span>
        </button>
      </footer>
    </article>
  )
}

/** Posts on their way, in the shape they'll have. */
export const FeedSkeleton = () => (
  <div className="fd-list skel-group" aria-busy aria-label="Loading the feed">
    {[0, 1].map((i) => (
      <div key={i} className="home-card fd-post">
        <div className="fd-board">
          <SkelBoard />
        </div>
        <div className="fd-who">
          <Skel w="40px" h="40px" className="fd-face" />
          <span className="person-text">
            <Skel w="110px" h="14px" />
            <Skel w="80px" h="11px" />
          </span>
        </div>
        <div className="fd-words">
          <Skel w="70%" h="22px" />
          <span className="fd-tiles">
            <Skel h="62px" />
            <Skel h="62px" />
            <Skel h="62px" />
          </span>
        </div>
        <div className="fd-acts">
          <Skel w="140px" h="40px" />
        </div>
      </div>
    ))}
  </div>
)

let wanted: number | null = null
/** The post opened from Home: the feed starts at it. */
export const wantPost = (id: number) => {
  wanted = id
}
/** Brings it into view once the list is there. */
export function useWantedPost(ready: boolean) {
  useLayoutEffect(() => {
    if (!ready || wanted === null) return
    const id = wanted
    wanted = null
    // After the page has come in, which starts it at the top.
    requestAnimationFrame(() => document.querySelector(`[data-post="${id}"]`)?.scrollIntoView({ block: 'center' }))
  }, [ready])
}
