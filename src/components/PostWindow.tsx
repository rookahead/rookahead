import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { openAccountPage, useAccount } from '../lib/account'
import type { GameReport } from '../lib/classify'
import { CLIP_MAX, SAY_MAX, sharePost, TITLE_MAX, type Part } from '../lib/feed'
import { bigMove, markOf, movesIn, positionsOf, tilesOf } from '../lib/feedGame'
import { clipAt, clipTo, firstPart, kindOf, openingName, readyThing, sharing, suggestedTitle, type Ready, type Thing } from '../lib/feedThings'
import type { MyGame } from '../lib/myGames'
import { navigate } from '../lib/router'
import type { BoardTheme } from '../lib/settings'
import { fromSharedGame, type SharedGame } from '../lib/share'
import { mainline } from '../lib/tree'
import { YEAR } from '../lib/year'
import { ClassIcon } from './ClassIcon'
import { CoachFace } from './CoachFace'
import { EvalGraph } from './EvalGraph'
import { GameBoard, MileBoard, MomentIcon, RewindBoard, Tiles } from './FeedPost'
import { MiniBoard } from './MiniBoard'
import { NavIcon } from './NavIcons'
import { PillTabs } from './PillTabs'
import { SkelBoard } from './Skeleton'
import { TypedLine } from './TypedLine'
import { closeWindow, turnWindow, WindowDialog } from './WindowDialog'
import '../feed.css'

// Posting on the feed. A thing to post opens at its window: how much of the game to show, a title and a few words. From
// Home, Cassie shows you what there is first; from the feed, it's a list.

interface Props {
  /** What it opens at: Cassie's two, everything there is, or one thing already picked. */
  start: 'moments' | 'things' | Thing
  /** What those list; null while it's looked for. */
  things: Thing[] | null
  /** Your profile is public. */
  may: boolean
  /** Every game of yours, for what one did to your rating. */
  games: MyGame[]
  theme: BoardTheme
  /** It's on the feed. */
  onShared?: () => void
  onClose: () => void
}

export function PostWindow({ start, things, may, games, theme, onShared, onClose }: Props) {
  const guest = useAccount().status === 'guest'
  const [picked, setPicked] = useState<Thing | null>(typeof start === 'string' ? null : start)
  // Cassie's two stay as they were while the window's open: one that's just gone up doesn't change her line.
  const [shown] = useState(things)
  const list = start === 'moments' ? shown : things
  const turn = (t: Thing | null) => turnWindow(document.querySelector('dialog.fd-dialog'), () => setPicked(t))
  const pick = (t: Thing) => {
    if (!guest) return turn(t)
    onClose()
    openAccountPage('signup')
  }
  const onBack = picked && typeof start === 'string' ? () => turn(null) : undefined
  if (!may && !guest && (picked || start !== 'moments'))
    return (
      <WindowDialog title="Post to feed" className="fd-dialog" onBack={onBack} onClose={onClose}>
        <div className="fd-none">
          <p>Only a public profile can share here.</p>
          <button className="btn line-btn" onClick={(e) => navigate('/settings/privacy', { from: e.currentTarget.closest('dialog'), gone: onClose })}>
            Privacy settings
          </button>
        </div>
      </WindowDialog>
    )
  if (picked)
    return (
      <WindowDialog title="Post to feed" className="fd-dialog post-dialog" onBack={onBack} onClose={onClose}>
        <Make key={picked.key} thing={picked} games={games} theme={theme} onShared={onShared} />
      </WindowDialog>
    )
  if (start === 'moments')
    return (
      <WindowDialog title="Show it off" className="fd-dialog" onClose={onClose}>
        <Moments things={list ?? []} onPick={pick} />
      </WindowDialog>
    )
  return (
    <WindowDialog title="Post to feed" className="fd-dialog" onClose={onClose}>
      {list?.length ? (
        <ul className="fd-things">
          {list.map((t) => (
            <li key={t.key}>
              <button onClick={() => pick(t)}>
                <span className="fd-thumb">{t.fen && t.game ? <MiniBoard fen={t.fen} orientation={t.game.color} theme={theme} lastMove={t.lastMove} label={t.title} /> : <MomentIcon kind={t.kind} facts={t.facts} />}</span>
                <span className="person-text">
                  <strong>{t.title}</strong>
                  <small>{t.sub}</small>
                </span>
                <NavIcon name="next" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="fd-none">
          <p>{list ? 'Nothing to share yet. Review a game you won, or beat Cassie.' : 'Looking through your games…'}</p>
        </div>
      )}
    </WindowDialog>
  )
}

/** Cassie, and the two things she'd show off. */
function Moments({ things, onPick }: { things: Thing[]; onPick: (t: Thing) => void }) {
  const line = things[0]?.said ?? ''
  return (
    <div className="moments">
      <div className="moments-talk">
        <span className="moments-face">
          <CoachFace happy moodKey={line} />
        </span>
        <p aria-label={line}>
          <TypedLine text={line} />
        </p>
      </div>
      <ul>
        {things.map((t) => (
          <li key={t.key}>
            <MomentIcon kind={t.kind} facts={t.facts} />
            <span className="person-text">
              <strong>{t.title}</strong>
              <small>{t.sub}</small>
            </span>
            <button className="btn line-btn" onClick={() => onPick(t)}>
              Post
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

type Mode = 'clip' | 'move' | 'game'
const MODES: [Mode, string][] = [
  ['clip', 'Clip'],
  ['move', 'One move'],
  ['game', 'Full game'],
]
/** The window has come in: opening a game would hold up its first frames. */
const COME_IN = 260

function Make({ thing, games, theme, onShared }: { thing: Thing; games: MyGame[]; theme: BoardTheme; onShared?: () => void }) {
  const { username } = useAccount()
  // undefined: being opened; null: it couldn't be read.
  const [ready, setReady] = useState<Ready | null | undefined>()
  useEffect(() => {
    let live = true
    void Promise.all([readyThing(thing, games, username ?? '').catch(() => null), new Promise((r) => setTimeout(r, COME_IN))]).then(([r]) => {
      if (!live) return
      setReady(r)
      if (r?.game) openingName(r.game).then((opening) => live && setReady({ ...r, facts: { opening, ...r.facts } }), () => {})
    })
    return () => {
      live = false
    }
    // The thing as it was opened, whatever your games do meanwhile.
  }, [])
  const [part, setPart] = useState<Part>({ ply: null, clip: null })
  // Yours once you've written one; until then it's named for what's shown.
  const [title, setTitle] = useState<string | null>(null)
  // A rewind says where to get one, until they write something else.
  const [say, setSay] = useState(thing.card ? `Get yours at rookahead.com/${YEAR}` : '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const post = async (dialog: HTMLDialogElement | null) => {
    if (!ready || busy) return
    setBusy(true)
    setError(null)
    const wrong = await sharing(ready, part, title ?? '', say).then(sharePost, () => 'This game couldn’t be read.')
    setBusy(false)
    if (wrong) return setError(wrong)
    closeWindow(dialog)
    onShared?.()
  }
  const suggested = ready ? suggestedTitle(ready, part) : ''
  return (
    <form
      className="post-make"
      onSubmit={(e) => {
        e.preventDefault()
        void post(e.currentTarget.closest('dialog'))
      }}
    >
      <div className={`post-show ${thing.game && !ready?.game ? 'waiting' : ''}`}>{ready?.game ? <Show game={ready.game} first={firstPart(ready)} legendary={ready.legendary} theme={theme} onChange={setPart} /> : thing.card ? <RewindBoard card={thing.card} /> : thing.facts ? <MileBoard facts={thing.facts} /> : <SkelBoard />}</div>
      <div className="post-words">
        <label htmlFor="post-title">Title</label>
        <input id="post-title" className="input" value={title ?? suggested} maxLength={TITLE_MAX} placeholder={suggested} autoComplete="off" onChange={(e) => setTitle(e.target.value)} />
        <label htmlFor="post-say">Description</label>
        <textarea id="post-say" className="input" value={say} maxLength={SAY_MAX} onChange={(e) => setSay(e.target.value)} />
        {ready && <Tiles tiles={tilesOf({ kind: kindOf(ready, part), facts: ready.facts, ply: part.ply, game: ready.game })} />}
        {(error || ready === null) && (
          <p className="form-error" role="alert">
            {error ?? 'This game couldn’t be read.'}
          </p>
        )}
        <div className="post-foot">
          <button className="btn fd-go" disabled={busy || !ready}>
            Post
          </button>
        </div>
      </div>
    </form>
  )
}

interface ShowProps {
  game: SharedGame
  /** The part it opens on. */
  first: Part
  legendary: number[]
  theme: BoardTheme
  onChange: (part: Part) => void
}

type Held = 0 | 1 | 'move' | 'clip'

/** How much of the game goes up, played as it will be: a clip of it, one move, or all of it. */
function Show({ game, first, legendary, theme, onChange }: ShowProps) {
  const last = game.moves.length
  const all = positionsOf(game)
  const [mode, setMode] = useState<Mode>('clip')
  const [ply, setPly] = useState(() => first.ply ?? legendary.find((n) => n > first.clip![0] && n <= first.clip![1]) ?? bigMove(game) ?? last)
  const [clip, setClip] = useState(first.clip!)
  // The end the arrows move: the last one touched.
  const [end, setEnd] = useState<0 | 1>(1)
  // While something's being moved the board stands at it; let go, it plays.
  const [held, setHeld] = useState<Held | null>(null)
  // How it was when it was taken hold of, and how far from its place that was.
  const grip = useRef({ off: 0, clip: first.clip! })
  // Where the board has got to.
  const [at, setAt] = useState(0)
  const [from, to] = clip
  const part = useMemo<Part>(() => ({ ply: mode === 'move' ? ply : null, clip: mode === 'clip' ? [from, to] : null }), [mode, ply, from, to])
  useEffect(() => onChange(part), [part, onChange])
  const { line, evals, report } = useMemo(() => {
    const { tree, evals, classes } = fromSharedGame(game)
    const report = { moves: Object.fromEntries(Object.entries(classes ?? {}).map(([id, cls]) => [id, { cls }])) } as unknown as GameReport
    return { line: mainline(tree), evals, report }
  }, [game])

  const move = (what: Held, i: number) => {
    const n = Math.min(last, Math.max(0, i))
    if (what === 'move') return setPly(Math.max(1, n))
    if (what === 'clip') return setClip((c) => clipAt(c, i, last))
    setEnd(what)
    setClip((c) => clipTo(c, what, n, last))
  }
  const across = (e: ReactPointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    return { i: ((e.clientX - box.left) / box.width) * last, px: (n: number) => box.left + (box.width * n) / last - e.clientX }
  }
  const grab = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (mode === 'game' || e.button !== 0) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    const { i, px } = across(e)
    let what: Held = 'move'
    if (mode === 'clip') {
      // Its bars are just outside the clip: near one, that end; anywhere else, the whole of it.
      const [a, b] = [px(from) - 6, px(to) + 6]
      what = Math.min(Math.abs(a), Math.abs(b)) > 16 ? 'clip' : Math.abs(a) < Math.abs(b) ? 0 : 1
    }
    setHeld(what)
    if (what === 0 || what === 1) setEnd(what)
    // Taken hold of, it stays put; pressed elsewhere, the move or the clip's middle comes there.
    const off = what === 'move' ? 0 : what !== 'clip' ? i - clip[what] : i > from && i < to ? i - from : (to - from) / 2
    grip.current = { off, clip }
    if (what === 'move' || what === 'clip') move(what, Math.round(i - off))
  }
  const pull = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (held === null) return
    const n = Math.round(across(e).i - grip.current.off)
    // From how the clip was: brought back, the other end is back too.
    if (held === 0 || held === 1) setClip(clipTo(grip.current.clip, held, Math.min(last, Math.max(0, n)), last))
    else move(held, n)
  }
  const letGo = () => setHeld(null)
  const keys = (what: 0 | 1 | 'move') => (e: KeyboardEvent) => {
    const step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
    if (!step) return
    e.preventDefault()
    move(what, (what === 'move' ? ply : clip[what]) + step)
  }
  const handle = (what: 0 | 1 | 'move', label: string, n: number) => (
    <span
      className={`post-end ${what === 'move' ? 'one' : what ? 'right' : 'left'} ${what === end ? 'on' : ''}`}
      style={{ left: `${(100 * n) / last}%` }}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={last}
      aria-valuenow={n}
      aria-valuetext={all[n].label ?? 'Start'}
      onKeyDown={keys(what)}
      onFocus={() => what !== 'move' && setEnd(what)}
    />
  )
  const wide = (a: number, b: number) => ({ left: `${(100 * a) / last}%`, width: `${(100 * (b - a)) / last}%` })
  const what = mode === 'move' ? 'move' : end
  const value = mode === 'move' ? ply : clip[end]
  const standing = held === null ? null : held === 'move' ? ply : clip[held === 'clip' ? 0 : held]
  const p = standing === null ? null : all[standing]
  const cls = all[ply].cls
  return (
    <>
      <PillTabs label="What to show" value={mode} options={MODES} onChange={setMode} />
      <div className="post-says">
        {mode === 'clip' ? (
          <>
            <b>{all[from + 1].label}</b> <span>to</span> <b>{all[to].label}</b> <em>{to - from}/{CLIP_MAX}</em>
          </>
        ) : mode === 'move' ? (
          <>
            {cls && <ClassIcon cls={cls} size={20} />}
            <b>{all[ply].label}</b>
          </>
        ) : (
          <b>{movesIn(game)} moves</b>
        )}
      </div>
      {p ? (
        <>
          <MiniBoard fen={p.fen} orientation={game.orientation} theme={theme} lastMove={p.from && p.to ? [p.from, p.to] : undefined} grade={markOf(game, part, standing!)} noArrow label={p.label ? `After ${p.label}` : 'The start'} />
          <div className="fd-bar" />
        </>
      ) : (
        <GameBoard key={`${mode} ${part.ply} ${part.clip}`} game={game} part={part} theme={theme} onPly={setAt} />
      )}
      <div className={`post-graph ${mode === 'game' ? '' : 'drag'}`} onPointerDown={grab} onPointerMove={pull} onPointerUp={letGo} onPointerCancel={letGo}>
        <div aria-hidden>
          {game.review ? (
            <EvalGraph line={line} evals={evals} currentIndex={null} onSelect={NOTHING} report={report} height={76} />
          ) : (
            all.slice(1).map((_, i) => <i key={i} className="post-tick" style={{ left: `${(100 * (i + 1)) / last}%` }} />)
          )}
          {mode === 'clip' && (
            <>
              <span className="post-out" style={wide(0, from)} />
              <span className="post-out" style={wide(to, last)} />
              <span className="post-band" style={wide(from, to)} />
            </>
          )}
          {mode !== 'move' && held === null && <span className="post-at" style={{ left: `${(100 * at) / last}%` }} />}
        </div>
        {mode === 'clip' && handle(0, 'Start', from)}
        {mode === 'clip' && handle(1, 'End', to)}
        {mode === 'move' && handle('move', 'Move', ply)}
      </div>
      <div className="post-foot-row">
        {mode !== 'game' && (
          <div>
            <button type="button" className="icon-btn" aria-label="One move earlier" disabled={value <= (what === 0 ? 0 : 1)} onClick={() => move(what, value - 1)}>
              <NavIcon name="next" />
            </button>
            <button type="button" className="icon-btn" aria-label="One move later" disabled={value >= (what === 0 ? last - 1 : last)} onClick={() => move(what, value + 1)}>
              <NavIcon name="next" />
            </button>
          </div>
        )}
      </div>
    </>
  )
}
const NOTHING = () => {}
