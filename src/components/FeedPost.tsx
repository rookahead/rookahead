import { Fragment, lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type ComponentType, type MouseEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { openAccountPage, useAccount } from '../lib/account'
import type { MoveClass } from '../lib/classify'
import { dropPost, likePost, type Facts, type GamePost, type Part, type Post, type PostKind } from '../lib/feed'
import { markOf, mileOf, opponentOf, positionsOf, resultOf, spanOf, tilesOf, titleOf, type Position } from '../lib/feedGame'
import { agoText } from '../lib/friends'
import { exportPgn } from '../lib/pgn'
import { askLevel } from '../lib/playStore'
import { profilePath } from '../lib/publicProfile'
import { navigate } from '../lib/router'
import { writeSession } from '../lib/session'
import type { BoardTheme } from '../lib/settings'
import { fromSharedGame, type SharedGame } from '../lib/share'
import { mainline } from '../lib/tree'
import { YEAR } from '../lib/year'
import { CARD_COLOR, type Card as YearCard } from '../lib/yearPost'
import { onCard } from '../lib/yearWords'
import { ClassIcon } from './ClassIcon'
import { Coin } from './Coin'
import { ConfirmDialog } from './ConfirmDialog'
import { Face } from './DefaultFace'
import { Link } from './Link'
import { MiniBoard } from './MiniBoard'
import { ResultMark } from './ResultMark'
import { COACH_HEAD } from './RookCoach'
import { Skel, SkelBoard } from './Skeleton'
import { Cassie } from './YearCassie'
import '../feed.css'

// A post on the feed: its board, and beside it (under it on a phone) who shared it, what it is and the facts. A
// Brilliant move waits to be shown; a game, a clip of it or any other move plays by itself while it's on screen. A
// milestone has its coin in the board's place, and a card of someone's rewind the card, cut to a square.

export const HEART = 'M12 20s-7-4.4-8.9-8.8C1.7 8 3.6 4.5 7 4.5c2 0 3.5 1.1 5 2.8 1.5-1.7 3-2.8 5-2.8 3.4 0 5.3 3.5 3.9 6.7C19 15.6 12 20 12 20z'

const Heart = () => (
  <svg viewBox="0 0 24 24" aria-hidden>
    <path d={HEART} />
  </svg>
)

/** The heart, and how many have pressed it. `quiet`: no number until somebody has. */
export function Like({ post, quiet = false }: { post: Post; quiet?: boolean }) {
  const guest = useAccount().status === 'guest'
  return (
    <button className={`fd-like ${post.liked ? 'on' : ''}`} onClick={() => (guest ? openAccountPage('signup') : void likePost(post))} aria-label="Like" aria-pressed={post.liked}>
      <Heart />
      {(!quiet || post.likes > 0) && <span>{post.likes}</span>}
    </button>
  )
}

/** Cassie, beaten: X eyes, and her head tipped. */
const CassieOut = () => (
  <svg className="fd-cassie" viewBox="6 4 108 112" aria-hidden>
    <g transform="rotate(-6 60 60)">
      <path d={COACH_HEAD} />
      <path className="x" d="M37 44L53 60M53 44L37 60M67 44L83 60M83 44L67 60" />
    </g>
  </svg>
)

/** What it is, before its title: a Brilliant move's badge, Cassie beaten, or how the game went. */
function Mark({ kind, game, cls = 'brilliant' }: { kind: PostKind; game: SharedGame | null; cls?: MoveClass }) {
  if (kind === 'milestone' || !game) return null
  if (kind === 'legendary')
    return (
      <span className="fd-mark" aria-hidden>
        <ClassIcon cls={cls} size={28} />
      </span>
    )
  const how = resultOf(game)
  if (kind === 'cassie' && how === 'win') return <CassieOut />
  return how && <ResultMark result={how} />
}

export const PostTitle = ({ post }: { post: Post }) => (
  <>
    <Mark kind={post.kind} game={post.game} cls={post.kind === 'legendary' ? positionsOf(post.game)[post.ply!]?.cls : undefined} />
    <span>{titleOf(post)}</span>
  </>
)

/** A milestone's coin, where a game has its board. */
export const MileBoard = ({ facts }: { facts: Facts }) => (
  <div className="mile-board">
    <Coin facts={facts} />
    <small>{mileOf(facts)[1]}</small>
  </div>
)

const YearSquare = lazy(async (): Promise<{ default: ComponentType<{ card: YearCard }> }> => {
  try {
    const m = await import('./YearSquare')
    await m.ready()
    return { default: m.YearSquare }
  } catch {
    // Offline: it stays the card's colour.
    return { default: () => null }
  }
})

/** A card of the year, where a game has its board. */
export const RewindBoard = ({ card }: { card: YearCard }) => (
  <div className="yr-sq" style={{ background: CARD_COLOR[card.id] }}>
    <Suspense fallback={null}>
      <YearSquare card={card} />
    </Suspense>
  </div>
)

/** What Cassie says of the card, where a post has its facts. */
function CardSays({ card }: { card: YearCard }) {
  const said = onCard(card.id, card.year)
  return (
    said && (
      <p className="yr-says">
        <svg viewBox="2 2 96 100" aria-hidden>
          <Cassie mood={said.mood} head="var(--mascot)" ink="var(--mascot-ink)" />
        </svg>
        <span>{said.text}</span>
      </p>
    )
  )
}

/** Its number alone, in a small square; thousands of wins as "1K". */
const MileTile = ({ facts }: { facts: Facts }) => (
  <div className="mile-board">
    <b>{facts.what === 'wins' && facts.n! >= 1000 ? `${facts.n! / 1000}K` : mileOf(facts)[0]}</b>
  </div>
)

/** A thing in a small square: its badge, Cassie beaten, the win, or the milestone's number. */
export const MomentIcon = ({ kind, facts }: { kind: PostKind; facts?: Facts }) => (
  <span className="moment-icon" aria-hidden>
    {kind === 'milestone' ? <MileTile facts={facts ?? {}} /> : kind === 'cassie' ? <CassieOut /> : <ClassIcon cls="brilliant" size={56} />}
  </span>
)

const moveOf = (p: Position): [string, string] | undefined => (p.from && p.to ? [p.from, p.to] : undefined)

/** The position a post is known by before it plays anything: a Brilliant move's, before it's made; else where it ends. */
export const restOf = ({ kind, ply, clip, game }: Pick<GamePost, 'kind' | 'ply' | 'clip' | 'game'>): Position => {
  const all = positionsOf(game)
  return all[kind === 'legendary' ? ply! - 1 : (ply ?? clip?.[1] ?? all.length - 1)]
}

/** A clip or a move goes by at a move a second; a whole game quicker, slowing for a verdict. */
const FIRST_MS = 600
const MOVE_MS = 1000
const GAME_MS = 700
const MARK_MS = 1400
/** On the last move, before it's played again. */
const REST_MS = 2600

const PLAY = <path d="M8 5.2v13.6a1 1 0 0 0 1.5.86l11-6.8a1 1 0 0 0 0-1.72l-11-6.8A1 1 0 0 0 8 5.2Z" />
const PAUSE = (
  <>
    <rect x="6" y="5" width="4.2" height="14" rx="1.5" />
    <rect x="13.8" y="5" width="4.2" height="14" rx="1.5" />
  </>
)

interface PlayProps {
  game: SharedGame
  part: Part
  /** It stands at its first move until it plays, rather than at its last. */
  ready?: boolean
  /** From the start again, after a rest on the last move. */
  loop?: boolean
}

/** Where a board has got to in what it plays, by itself while most of it is on screen; not for anyone who'd rather things kept still. */
function usePlay({ game, part, ready = false, loop = false }: PlayProps) {
  const [from, to] = spanOf(game, part)
  // Null until it first plays. `play` counts the moves made, for the board to slide each.
  const [at, setAt] = useState<{ ply: number; play: number } | null>(ready ? { ply: from, play: 0 } : null)
  const [on, setOn] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  // Paused by hand: it stays paused.
  const held = useRef(false)
  const over = at?.ply === to
  const finished = useRef(false)
  useEffect(() => {
    finished.current = over && !loop
    if (finished.current) setOn(false)
  }, [over, loop])

  const mark = at && at.ply > from ? markOf(game, part, at.ply) : undefined
  const whole = !part.ply && !part.clip
  useEffect(() => {
    if (!on || (over && !loop)) return
    if (!at) return setAt({ ply: from, play: 0 })
    const t = setTimeout(() => setAt(over ? { ply: from, play: 0 } : { ply: at.ply + 1, play: at.play + 1 }), over ? REST_MS : !at.play ? FIRST_MS : !whole ? MOVE_MS : mark ? MARK_MS : GAME_MS)
    return () => clearTimeout(t)
  }, [on, over, loop, at, from, whole, mark])

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const watch = new IntersectionObserver(
      (all) => {
        // How it is now: coming in with its window, it's off screen and on in one go.
        if (!all[all.length - 1].isIntersecting) setOn(false)
        else if (!held.current && !finished.current) setOn(true)
      },
      { threshold: 0.8 },
    )
    watch.observe(box.current!)
    return () => watch.disconnect()
  }, [])

  const toggle = () => {
    held.current = on
    if (over) setAt({ ply: from, play: 0 })
    setOn(!on)
  }
  // Pressed along the bar, it goes on from there.
  const seek = (e: MouseEvent<HTMLButtonElement>) => {
    const line = e.currentTarget.getBoundingClientRect()
    held.current = false
    setAt({ ply: Math.min(to - 1, from + Math.floor(((e.clientX - line.left) / line.width) * (to - from))), play: 0 })
    setOn(true)
  }
  return { box, at, on, mark, from, to, toggle, seek }
}

interface MovingBoardProps {
  game: SharedGame
  part: Part
  theme: BoardTheme
  /** An arrow with each verdict, as on your own Brilliant moves. */
  arrow?: boolean
}

/** What a post shows, played over and over with nothing to press: on Home's cards, and a post of one move. */
export function MovingBoard({ game, part, theme, arrow = false }: MovingBoardProps) {
  const { box, at, mark, from } = usePlay({ game, part, ready: !matchMedia('(prefers-reduced-motion: reduce)').matches, loop: true })
  const ply = at?.ply ?? spanOf(game, part)[1]
  const p = positionsOf(game)[ply]
  return (
    <div ref={box}>
      <MiniBoard fen={p.fen} orientation={game.orientation} theme={theme} lastMove={moveOf(p)} grade={at ? mark : markOf(game, part, ply)} noArrow={!arrow} play={ply > from ? (at?.play ?? 0) : 0} captured={p.captured} label={p.label ? `After ${p.label}` : 'The start'} />
    </div>
  )
}

interface GameBoardProps extends MovingBoardProps {
  /** In the window it's posted from: it stands at its first move, and says where it has got to. */
  onPly?: (ply: number) => void
}

/** What a post shows of its game, played move by move with a badge on each that stood out. It stops on the last. */
export function GameBoard({ game, part, theme, onPly }: GameBoardProps) {
  const all = positionsOf(game)
  const { box, at, on, mark, from, to, toggle, seek } = usePlay({ game, part, ready: !!onPly })
  const now = at?.ply ?? from
  useEffect(() => onPly?.(now), [now, onPly])

  const p = all[at?.ply ?? to]
  return (
    <>
      <div ref={box}>
        <MiniBoard fen={p.fen} orientation={game.orientation} theme={theme} lastMove={moveOf(p)} grade={mark} noArrow play={at?.play ?? 0} captured={p.captured} label={p.label ? `After ${p.label}` : 'The start'} />
      </div>
      <div className="fd-bar">
        <button type="button" className="fd-pause" onClick={toggle} aria-label={on ? 'Pause' : 'Play'}>
          <svg viewBox="0 0 24 24" aria-hidden>
            {on ? PAUSE : PLAY}
          </svg>
        </button>
        <button type="button" className="fd-seg" onClick={seek} tabIndex={-1} aria-label="Play from here">
          {/* Begun again, it's empty at once, rather than running back. */}
          <i style={{ width: `${(100 * (now - from)) / (to - from)}%`, transition: now === from ? 'none' : undefined }} />
        </button>
      </div>
    </>
  )
}

/** Its game, opened as Game review with the review it came with; without one, it's reviewed there. */
function openReview({ game }: GamePost) {
  const { tree, headers, orientation, evals } = fromSharedGame(game)
  writeSession({ pgn: exportPgn(mainline(tree), headers, { clocks: false }), orientation, currentPly: 0, evals, classes: game.review?.classes, ...(game.review ? { replay: true } : { review: true }) })
}

/** The dots at its corner: taking down your own, or reporting somebody else's. */
export function OwnMenu({ thing, mine, says, onDrop }: { thing: string; mine: boolean; says: string; onDrop: () => Promise<boolean> }) {
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState<{ top: number; right: number; in: Element } | null>(null)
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
    // (In a dialog, over it.)
    setAt(at ? null : { top: Math.round(r.bottom + 4), right: Math.round(window.innerWidth - r.right), in: button.current!.closest('dialog') ?? document.body })
  }
  const word = mine ? 'Delete' : 'Report'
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
          <div ref={menu} className="gear-menu fd-menu" style={{ top: at.top, right: at.right }} role="menu" aria-label="More">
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
          at.in,
        )}
      {asking && (
        <ConfirmDialog title={`${word} this ${thing}?`} confirm={word} danger onConfirm={() => void onDrop().then((done) => setError(!done))} onClose={() => setAsking(false)}>
          <p>{mine ? says : 'We’ll look at it, and you won’t see it again.'}</p>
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

interface PostProps {
  post: Post
  theme: BoardTheme
  /** Just shared: it comes in. */
  arrived: boolean
  onOpenAnalysis: () => void
}

/** What a post has beside its board. */
interface Parts {
  board: ReactNode
  fact?: ReactNode
  /** In the tiles' place. */
  says?: ReactNode
  act?: ReactNode
  hides?: () => void
}

export function FeedPost(props: PostProps) {
  const { post } = props
  if (post.kind === 'milestone') return <Card {...props} board={<MileBoard facts={post.facts} />} />
  if (post.kind !== 'rewind') return <GameCard {...props} post={post} />
  return (
    <Card
      {...props}
      board={<RewindBoard card={post.card} />}
      says={<CardSays card={post.card} />}
      act={
        <button className="btn line-btn" onClick={() => navigate(`/${YEAR}`)}>
          See your rewind
        </button>
      }
    />
  )
}

function GameCard(props: PostProps & { post: GamePost }) {
  const { post, theme, onOpenAnalysis } = props
  // A Brilliant move's: how many times it's been shown.
  const [shown, setShown] = useState(0)
  const { kind, game, ply } = post
  const rest = restOf(post)
  if (kind === 'legendary') {
    const move = positionsOf(game)[ply!]
    const show = () => setShown((n) => n + 1)
    const p = shown ? move : rest
    const turn = `${rest.fen.split(' ')[1] === 'w' ? 'White' : 'Black'} to move`
    return (
      <Card
        {...props}
        hides={show}
        board={<MiniBoard fen={p.fen} orientation={game.orientation} theme={theme} lastMove={moveOf(p)} grade={shown ? (move.cls ?? 'brilliant') : undefined} noArrow play={shown} captured={shown ? move.captured : undefined} label={shown ? `After ${p.label}` : turn} />}
        fact={
          shown ? (
            <b>{move.label}</b>
          ) : (
            <>
              <i className={`fd-turn ${turn[0].toLowerCase()}`} aria-hidden />
              {turn}
            </>
          )
        }
        act={
          <button className="btn line-btn" onClick={show}>
            {shown ? 'Play it again' : 'Show the move'}
          </button>
        }
      />
    )
  }
  const them = kind === 'game' ? opponentOf(game) : null
  const level = post.facts.level
  return (
    <Card
      {...props}
      board={ply ? <MovingBoard game={game} part={post} theme={theme} /> : <GameBoard game={game} part={post} theme={theme} />}
      fact={
        them && (
          <>
            vs {them.name} {them.rating && <small>({them.rating})</small>}
          </>
        )
      }
      act={
        kind === 'cassie' ? (
          <button
            className="btn line-btn"
            onClick={() => {
              if (level) askLevel(level)
              navigate('/play/computer')
            }}
          >
            {level ? `Play level ${level}` : 'Play Cassie'}
          </button>
        ) : (
          <button
            className="btn line-btn"
            onClick={() => {
              openReview(post)
              onOpenAnalysis()
            }}
          >
            {game.review ? 'Open the review' : 'Review the game'}
          </button>
        )
      }
    />
  )
}

/** An address of ours, and what may follow it at the end of a sentence. */
const OURS = /^(?:https?:\/\/)?(?:www\.)?(rookahead\.com((?:\/[\w-]+)*)\/?)([.,!?)]*)$/i

/** What they wrote, with our own addresses as links; anyone else's stay words. */
const Say = ({ text }: { text: string }) =>
  text.split(' ').map((word, i) => {
    const [, address, path, after] = OURS.exec(word) ?? []
    return (
      <Fragment key={i}>
        {i > 0 && ' '}
        {!address ? word : path === `/${YEAR}` ? <Link to={path}>{address}</Link> : <a href={path || '/'}>{address}</a>}
        {after}
      </Fragment>
    )
  })

/** A post's three facts. */
export function Tiles({ tiles }: { tiles: ReturnType<typeof tilesOf> }) {
  if (!tiles.length) return null
  return (
    <ul className={`fd-tiles ${tiles.some(([v]) => v.length > 10) ? 'long' : ''}`}>
      {tiles.map(([value, label]) => (
        <li key={label}>
          <b>{value}</b>
          <small>{label}</small>
        </li>
      ))}
    </ul>
  )
}

function Card({ post, arrived, board, fact, says, act, hides }: PostProps & Parts) {
  const guest = useAccount().status === 'guest'
  return (
    <article className={`home-card fd-post ${post.kind} ${arrived ? 'new' : ''}`} data-post={post.id} aria-label={`${post.username}: ${titleOf(post)}`}>
      <div className={`fd-board ${hides ? 'hides' : ''}`} onClick={hides}>
        {board}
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
        {!guest && <OwnMenu thing="post" mine={post.mine} says="It leaves the feed, with its likes." onDrop={() => dropPost(post)} />}
      </header>
      <div className="fd-words">
        <h2>
          <PostTitle post={post} />
        </h2>
        {post.say && (
          <p className="fd-say">
            <Say text={post.say} />
          </p>
        )}
        {fact && <p className="fd-fact">{fact}</p>}
        {says}
        <Tiles tiles={tilesOf(post)} />
      </div>
      <footer className="fd-acts">
        {act}
        <Like post={post} />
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
          <Skel w="40px" h="40px" className="skel-round" />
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
/** The post opened from Home, or from the game it's of: the feed starts at it. */
export const wantPost = (id: number) => {
  wanted = id
}
/** The same from anywhere, the feed itself too: there already, it's brought into view at once. */
export const showPost = (id: number) => {
  const here = document.querySelector(`[data-post="${id}"]`)
  if (here?.checkVisibility()) here.scrollIntoView({ block: 'center', behavior: 'smooth' })
  else wantPost(id)
}
/** Brings it into view once it's there; one further down is asked for (`more`) until it is. */
export function useWantedPost(posts: Post[] | null, more: (() => void) | null) {
  useLayoutEffect(() => {
    if (!posts || wanted === null) return
    const id = wanted
    if (!posts.some((p) => p.id === id) && more && (posts.at(-1)?.id ?? 0) > id) return more()
    wanted = null
    // After the page has come in, which starts it at the top.
    requestAnimationFrame(() => document.querySelector(`[data-post="${id}"]`)?.scrollIntoView({ block: 'center' }))
    // Looked for again as each lot comes.
  }, [posts])
}
