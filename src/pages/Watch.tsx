import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Board } from '../components/Board'
import { Face } from '../components/DefaultFace'
import { Link } from '../components/Link'
import { MoveList } from '../components/MoveList'
import { MoveStrip } from '../components/MoveStrip'
import { NavIcon, SolidIcon } from '../components/NavIcons'
import { PageHeader } from '../components/PageHeader'
import { PlayerBar } from '../components/PlayerBar'
import { ResultMark } from '../components/ResultMark'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { LEFT_ALONE_MS, useAwake } from '../lib/awake'
import { lowTimeMs } from '../lib/clock'
import { formatClockFace } from '../lib/clocks'
import type { Color } from '../lib/evaluation'
import { useFriends } from '../lib/friends'
import { endMarks } from '../lib/gameEnd'
import { useImmersive } from '../lib/immersive'
import { gamePgn } from '../lib/lichessPlay'
import { materialDiff } from '../lib/material'
import { loadOpeningBook, openingOf, type OpeningBook } from '../lib/openings'
import { goBack } from '../lib/router'
import { writeSession } from '../lib/session'
import type { Settings } from '../lib/settings'
import { moveSoundKind, playSound } from '../lib/sound'
import { addLine, createTree, mainline, ROOT_ID } from '../lib/tree'
import { clocksNow, endWords, useWatchedGame } from '../lib/watchGame'
import { BackButton, MainAction, MoveSteps, OverActions, ResultCard, RoundButton } from './play/parts'

const NO_SHAPES: never[] = []
const other = (c: Color): Color => (c === 'white' ? 'black' : 'white')

/**
 * A friend's game on Lichess as it's played (/watch/<id>), in an online game's frame: the board, its moves to look back
 * through, and once it's over, how it ended and its review.
 */
export function WatchPage({ id, settings, onOpenAnalysis }: { id: string; settings: Settings; onOpenAnalysis: () => void }) {
  const phone = useMediaQuery('(max-width: 1140px)')
  const { friends } = useFriends()
  const { game, missing } = useWatchedGame(id)
  const [now, setNow] = useState(Date.now())
  const [fetching, setFetching] = useState(false)
  const [failed, setFailed] = useState(false)
  useImmersive(!missing)
  useAwake(!missing && !game.end, LEFT_ALONE_MS, game.moves)
  const friendOf = (c: Color) => {
    const name = game.players?.[c].name.toLowerCase()
    return friends.find((f) => f.status === 'accepted' && f.lichess?.toLowerCase() === name)
  }
  // Your friend at the foot of the board, as they sit, until you turn it.
  const side: Color = friendOf('black') && !friendOf('white') ? 'black' : 'white'
  const [flipped, setFlipped] = useState(false)
  const foot = flipped ? other(side) : side

  useEffect(() => {
    if (game.end) return
    const t = setInterval(() => setNow(Date.now()), 200)
    return () => clearInterval(t)
  }, [game.end])
  // Each move as it comes, not the ones made before you opened it.
  const seen = useRef<number | null>(null)
  useEffect(() => {
    if (!game.players) return
    if (seen.current !== null && game.moves > seen.current && game.san) playSound(moveSoundKind(game.san), settings.soundVolume)
    seen.current = game.moves
  }, [game.moves, game.players])

  const { tree, line } = useMemo(() => {
    const t = addLine(createTree(game.start), ROOT_ID, game.line).tree
    return { tree: t, line: mainline(t) }
  }, [game.start, game.line])
  const last = line.length - 1
  // Looking back: the move on show, or null for the game as it stands. A new move leaves you where you are.
  const [viewPly, setViewPly] = useState<number | null>(null)
  const ply = Math.min(viewPly ?? last, last)
  const live = viewPly === null || viewPly >= last
  const node = line[ply]
  const fen = live ? game.fen : node.fen
  const show = useCallback((to: number) => setViewPly(to >= last ? null : Math.max(0, to)), [last])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select, dialog[open]') || e.metaKey || e.ctrlKey || e.altKey) return
      const actions: Record<string, () => void> = { ArrowLeft: () => show(ply - 1), ArrowRight: () => show(ply + 1), ArrowUp: () => show(0), ArrowDown: () => show(last), f: () => setFlipped((f) => !f) }
      if (!actions[e.key]) return
      e.preventDefault()
      actions[e.key]()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [show, ply, last])
  const [book, setBook] = useState<OpeningBook | null>(null)
  useEffect(() => {
    void loadOpeningBook().then(setBook)
  }, [])
  const opening = useMemo(() => (book ? openingOf(book, line.slice(0, ply + 1)) : undefined), [book, line, ply])

  const nameOf = (c: Color) => friendOf(c)?.username ?? game.players?.[c].name ?? ''
  const material = materialDiff(fen)
  const clocks = clocksNow(game, Math.max(now, game.at))
  const turn: Color = game.fen.split(' ')[1] === 'w' ? 'white' : 'black'
  const bar = (c: Color) => {
    const p = game.players?.[c]
    const friend = friendOf(c)
    const s = clocks?.[c]
    return (
      <PlayerBar
        color={c}
        name={p ? `${p.title ? `${p.title} ` : ''}${nameOf(c)}` : ' '}
        avatar={friend && <Face url={friend.avatarUrl} name={friend.username} />}
        rating={p?.rating != null ? String(p.rating) : undefined}
        captured={material.captured[c]}
        advantage={material.advantage[c]}
        clock={s != null && <span className={`player-clock ${!game.end && turn === c ? 'running' : ''} ${!game.end && s * 1000 < lowTimeMs(0) ? 'low' : ''}`}>{formatClockFace(s)}</span>}
      />
    )
  }
  const review = async () => {
    setFetching(true)
    const pgn = await gamePgn(id)
    setFetching(false)
    if (!pgn) return setFailed(true)
    writeSession({ pgn, orientation: side, currentPly: 0, evals: {}, review: true })
    onOpenAnalysis()
  }
  const name = friendOf(side)?.username
  const what = [game.speed && game.speed[0].toUpperCase() + game.speed.slice(1), game.players && (game.rated ? 'Rated' : 'Casual')].filter(Boolean).join(' · ')
  const result = game.end?.winner === 'white' ? '1-0' : game.end?.winner === 'black' ? '0-1' : '1/2-1/2'
  const called = game.end && /^(aborted|noStart)$/.test(game.end.status)

  if (missing)
    return (
      <div className="home-page">
        <PageHeader phoneOnly back="/friends" phoneTitle="Watch" />
        <main className="profile player-page">
          <section className="home-card player-missing">
            <h1>No game here</h1>
            <p>It may have just ended.</p>
            <Link to="/friends" className="btn primary">
              Friends
            </Link>
          </section>
        </main>
      </div>
    )

  const title = name ? `${name}’s game` : 'Watch'
  const words = endWords(game, nameOf)
  // Won or lost as your friend sees it; a game between two others has no side to take.
  const mark = !game.end || called ? null : game.end.winner === null ? 'draw' : !friendOf(side) ? null : game.end.winner === side ? 'win' : 'loss'
  const canReview = Boolean(game.end) && !called
  const select = (nodeId: string) => show(line.findIndex((n) => n.id === nodeId))
  const problem = failed && <p className="form-error">Couldn’t get the game. Try again in a moment.</p>
  const lichess = (
    <a className="icon-btn rp-round" href={`https://lichess.org/${id}`} target="_blank" rel="noreferrer" aria-label="Open on Lichess" title="Open on Lichess">
      <SolidIcon name="out" />
    </a>
  )
  const steps = <MoveSteps ply={ply} last={last} live={live} onShow={show} />

  return (
    <div className="play-page watch-page">
      <PageHeader phoneOnly back="/friends" phoneTitle={title} phoneSub={what || undefined} />
      <main className="play-layout play-game online-game">
        <section className="play-board">
          <div className="online-bar">{bar(other(foot))}</div>
          <Board
            fen={fen}
            orientation={foot}
            lastMove={(live ? (game.lastMove as [never, never] | null) : node.from && node.to && [node.from, node.to]) || undefined}
            shapes={NO_SHAPES}
            theme={settings.boardTheme}
            coordinates={settings.coordinates}
            onMove={() => {}}
            locked
            ends={game.end && !called && live ? endMarks(game.fen, { result, termination: game.end.status === 'resign' ? 'resignation' : game.end.status === 'outoftime' ? 'timeout' : game.end.status }) : undefined}
          />
          <div className="online-bar">{bar(foot)}</div>
        </section>
        <aside className="panel play-panel">
          {phone ? (
            <div className={`an coach-phone cassie-phone online-phone ${game.end ? 'over' : ''}`}>
              <div className="cassie-strip">
                <MoveStrip tree={tree} currentId={node.id} onSelect={select} />
              </div>
              {canReview && (
                <button className="cassie-review" onClick={() => void review()} disabled={fetching}>
                  {mark && <ResultMark result={mark} />}
                  <span className="cassie-review-words">
                    <strong>{fetching ? 'One moment…' : 'Review the game'}</strong>
                    <span>{`${words.title} ${words.detail}`.trim()}</span>
                  </span>
                  <NavIcon name="next" />
                </button>
              )}
              {called && <p className="watch-off">{words.title}</p>}
              {problem}
              <div className="an-foot">
                {lichess}
                <RoundButton icon="flip" label="Flip board" onClick={() => setFlipped((f) => !f)} />
                {steps}
              </div>
            </div>
          ) : (
            <div className="an">
              <div className="an-top">
                <BackButton to="Friends" onClick={() => goBack('/friends')} />
                <h1 className="watch-title">
                  {title}
                  {what && <small>{what}</small>}
                </h1>
                <span className="an-end" />
                {lichess}
              </div>
              {canReview && (
                <OverActions>
                  <MainAction label={fetching ? 'One moment…' : 'Review game'} onClick={() => void review()} disabled={fetching} />
                </OverActions>
              )}
              <div className="an-cards">
                {game.end && <ResultCard result={mark} title={words.title} detail={words.detail} />}
                {problem}
                <section className="an-card an-moves">
                  <p className="an-opening" title={opening ? `${opening.eco} ${opening.name}` : undefined}>
                    {ply === 0 ? 'Starting position' : (opening?.name ?? '')}
                  </p>
                  <MoveList tree={tree} currentId={node.id} onSelect={select} report={null} emptyText="Their moves appear here." />
                </section>
              </div>
              <div className="an-foot">
                <RoundButton icon="flip" label="Flip board" onClick={() => setFlipped((f) => !f)} />
                {steps}
              </div>
            </div>
          )}
        </aside>
      </main>
    </div>
  )
}
