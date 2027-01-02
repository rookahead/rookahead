import type { DrawShape } from '@lichess-org/chessground/draw'
import { HoldButton } from '../../components/HoldButton'
import type { Key } from '@lichess-org/chessground/types'
import { Chess } from 'chess.js'
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Board } from '../../components/Board'
import { Face } from '../../components/DefaultFace'
import { AvatarFace } from '../../components/UserCard'
import { CoachBeta } from '../../components/CoachCard'
import { CoachFace } from '../../components/CoachFace'
import { Link } from '../../components/Link'
import { OpenGameDialog } from '../../components/LoadGameDialog'
import { NavIcon } from '../../components/NavIcons'
import { SWORDS } from '../../components/PeopleIcons'
import { PuzzleIcon } from '../../components/PuzzleIcons'
import { NavItemIcon } from '../../components/Sidebar'
import { SpeedIcon } from '../../components/SpeedIcon'
import { WindowDialog } from '../../components/WindowDialog'
import { XpChip } from '../../components/Xp'
import { useEngine } from '../../hooks/useEngine'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { useMoveSounds } from '../../hooks/useMoveSounds'
import { usePlayerPhotos } from '../../hooks/usePlayerPhotos'
import { usePuzzleCode } from '../../hooks/usePuzzleCode'
import { useAccount } from '../../lib/account'
import { LEFT_ALONE_MS, useAwake } from '../../lib/awake'
import type { Color } from '../../lib/evaluation'
import type { Beat } from '../../lib/cassie'
import { formatTimeControl } from '../../lib/chesscom'
import { keeps } from '../../lib/endgame'
import { isLichessUrl } from '../../lib/lichess'
import { cachedPlan, lineGoal, mateFor, MAX_ENDGAME, planMistake, tacticEnd, type LinePlan, type LineSearch } from '../../lib/mistakeLine'
import { acceptable, loadMistakes, notCleared, type MistakePuzzle } from '../../lib/mistakes'
import { closingLine, hintLine, othersLine, storyLine, tipLine, wrongLine } from '../../lib/mistakeWords'
import { tellLine } from '../../lib/mistakeTold'
import { countText, MISTAKE_NAMES, MISTAKE_TYPES, MISTAKES_NAME } from '../../lib/mistakeTypes'
import { canPlayOut, playItOut } from '../../lib/practice'
import { puzzleNumber } from '../../lib/puzzleId'
import { localDayNumber } from '../../lib/puzzles'
import { numberMistake, recordMistakeSolved } from '../../lib/puzzleStore'
import { writeSession } from '../../lib/session'
import type { Settings } from '../../lib/settings'
import { decodeShare, fromSharedGame } from '../../lib/share'
import { speedOf } from '../../lib/speed'
import { playSound } from '../../lib/sound'
import { mainline, mainlineToPgn } from '../../lib/tree'
import { ANALYSE } from '../../lib/nav'
import { logUse } from '../../lib/usage'
import { CassieFace, EmptyBoard, lastMoveOf, FloatingArrows, PuzzleLayout, toMove, useStepKeys, walk, type ViewProps, sideName } from './shared'

/** The finished puzzle you left for the Analysis board or to play on: Back lands on it, as you left it. */
interface LeftAt {
  mistake: MistakePuzzle
  plan: LinePlan
  phase: 'solved' | 'shown'
  line: string[]
}
let leftAt: LeftAt | null = null

export function MistakesView({ progress, update, settings, updateSettings, headerSlot, onOpenAnalysis }: ViewProps) {
  const [queue, setQueue] = useState<MistakePuzzle[] | null>(null)
  // Counts moves through the queue, so a mistake that comes round again starts afresh.
  const [round, setRound] = useState(0)
  const solvedAtStart = useRef(progress.mistakesSolved)
  const [back] = useState(leftAt)
  useEffect(() => {
    leftAt = null
    void loadMistakes(solvedAtStart.current).then((all) => setQueue(back ? [back.mistake, ...all.filter((m) => m.id !== back.mistake.id)] : all))
  }, [back])
  const { engine, status } = useEngine('lite', { threads: 1, hashMb: 16 })
  const [loadOpen, setLoadOpen] = useState(false)
  const [typesOpen, setTypesOpen] = useState(false)
  const day = localDayNumber(new Date())

  if (!queue) {
    return (
      <MistakePage
        board={<EmptyBoard settings={settings} bare />}
        told={{ head: MISTAKES_NAME, notes: ['Finding puzzles in your games.'] }}
        moodKey="mistakes-loading"
        headerSlot={headerSlot}
        go={
          <div className="rp-go">
            <button className="rp-morph" disabled>
              <span className="rp-morph-from">
                <PuzzleIcon name="hint" />
                Hint
              </span>
            </button>
          </div>
        }
      />
    )
  }
  const waiting = queue.filter((m) => notCleared(m, progress.mistakesCleared))
  const mistake = waiting.at(0)
  // Played out by the engine it won nothing plain: it's no puzzle (and stays out, lib/mistakeLine.ts).
  const drop = (id: string) => setQueue((q) => q?.filter((m) => m.id !== id) ?? q)
  const openGame = async (m: MistakePuzzle) => {
    const shared = await decodeShare(m.token)
    if ('error' in shared) return
    const { tree, headers, evals } = fromSharedGame(shared)
    // The position before the mistake: the id ends with the move's index in the main line. On the Analysis board, with
    // the engine on, so you can try other moves there.
    const index = Number(m.id.slice(m.id.lastIndexOf('#') + 1))
    writeSession({ pgn: mainlineToPgn(tree, headers), orientation: shared.orientation, currentPly: index, evals, classes: shared.review?.classes, engine: true, from: location.pathname })
    onOpenAnalysis()
  }
  const number = queue.length > 0 && (
    <MistakeKey
      // One you've just fixed stays in the queue until Next.
      left={waiting.filter((m) => !progress.mistakesSolved.includes(m.id))}
      at={mistake}
      ids={progress.mistakeIds}
      headerSlot={headerSlot}
      open={typesOpen}
      onOpen={() => setTypesOpen(true)}
      onClose={() => setTypesOpen(false)}
    />
  )
  if (!mistake) {
    const caughtUp = progress.mistakesSolved.length > 0 || queue.length > 0
    return (
      <MistakePage
        board={<EmptyBoard settings={settings} />}
        told={{ head: caughtUp ? 'All caught up' : 'Nothing to fix yet', tone: caughtUp ? 'good' : '', notes: ['Review a game. The mates, tactics and endgames you miss turn into puzzles here.'] }}
        happy={caughtUp}
        moodKey="mistakes-empty"
        go={
          <div className="rp-go mk-go-games">
            <Link to="/play" className="rp-btn">
              Play a game
            </Link>
            <button className="rp-morph next" onClick={() => setLoadOpen(true)}>
              <span className="rp-morph-to">Load a game</span>
            </button>
            <OpenGameDialog open={loadOpen} onClose={() => setLoadOpen(false)} settings={settings} updateSettings={updateSettings} onOpenAnalysis={onOpenAnalysis} />
          </div>
        }
        number={number}
        headerSlot={headerSlot}
      />
    )
  }
  return (
    <MistakeSolver
      // A fresh solver per step through the queue: nothing from the last mistake (its moves) carries over.
      key={`${mistake.id}/${round}`}
      turn={`${mistake.id}/${round}`}
      mistake={mistake}
      back={round === 0 && back?.mistake.id === mistake.id ? back : null}
      upcoming={waiting.find((m) => m.id !== mistake.id)}
      more={waiting.some((m) => m.id !== mistake.id)}
      number={number}
      headerSlot={headerSlot}
      engine={status?.state === 'ready' ? engine : null}
      settings={settings}
      onDrop={drop}
      onSolved={() => update((p) => recordMistakeSolved(p, mistake.id, day))}
      onReady={() => update((p) => numberMistake(p, mistake.id))}
      onNext={(solved) => {
        setRound((r) => r + 1)
        setQueue((q) => {
          const rest = q?.filter((m) => m.id !== mistake.id)
          return rest && !solved ? [...rest, mistake] : (rest ?? q)
        })
      }}
      onOpenGame={() => void openGame(mistake)}
    />
  )
}

/** What the coach says: a few words in bold italics, then the explanation, a step at a time. */
interface Told {
  head: string
  tone?: 'good' | 'bad' | ''
  /** What comes before the moves: what you played, where to look, how your try went. */
  notes?: string[]
  /** Your moves told, one step each. */
  steps?: string[]
  /** Once it's over: what you got out of it. */
  won?: string
  /** Whose move it is, while you look (said on a phone). */
  turn?: Color
}

/** What has just happened, for the coach's face: each one plays once. */
interface Cue {
  what: Beat
  n: number
}

/** The coach over its box. Every step stays: the box fills as you find the moves. */
function MistakeCoach({ told: { head, tone = '', notes = [], steps = [], won, turn }, happy, moodKey, beat, go }: { told: Told; happy: boolean; moodKey: string; beat?: Cue; go: ReactNode }) {
  return (
    <section className={`home-top mk-coach ${tone}`} role="status">
      <span className="home-coach-face">
        <CoachFace happy={happy} moodKey={`${moodKey}:${head}`} beat={beat} />
        <CoachBeta />
      </span>
      <div className={`mk-box ${won && steps.length > 3 ? 'long' : ''}`}>
        <div className="mk-told">
          <h1>
            {head}
            {turn && (
              <span className="mk-turn sp-say">
                <i className={turn} aria-hidden />
                {sideName(turn)} to move
              </span>
            )}
          </h1>
          {notes.map((s) => (
            <p key={s}>{s}</p>
          ))}
          {steps.length > 0 && (
            <ol className={steps.length > 1 ? 'many' : ''}>
              {steps.map((s, i) => (
                <li key={`${i}:${s}`}>{s}</li>
              ))}
            </ol>
          )}
          {won && <p className="mk-won">{won}</p>}
        </div>
        {go}
      </div>
    </section>
  )
}

/**
 * The page: which puzzle this is and the game it's from in a chip over the board, with your XP at the row's far end; beside the board the
 * coach with its box, which has the buttons at its foot, and the arrows under it. Phones: the same in one column, the coach's box under the board, the buttons at the foot and
 * the arrows floating.
 */
function MistakePage(props: { board: ReactNode; told: Told; happy?: boolean; moodKey: string; beat?: Cue; go: ReactNode; arrows?: ReactNode; corner?: ReactNode; number?: ReactNode; headerSlot?: HTMLElement | null }) {
  const { board, told, happy = false, moodKey, beat, go, arrows, corner, number, headerSlot } = props
  const phone = useMediaQuery('(max-width: 1140px)')
  const coach = <MistakeCoach told={phone ? told : { ...told, turn: undefined }} happy={happy} moodKey={moodKey} beat={beat} go={!phone && go} />
  const xp = (
    <span className="rated mk-xp">
      <XpChip />
    </span>
  )
  return (
    <PuzzleLayout
      className="puzzle-rated rated-page rated-board puzzle-mistakes"
      head={null}
      bare
      above={number || <span />}
      board={board}
    >
      {phone ? (
        <>
          {!number && <PhoneBar slot={headerSlot} id={'\u00a0'} />}
          {headerSlot && createPortal(xp, headerSlot)}
          <div className="rp-under-board">{coach}</div>
          <div className="rp-bar-foot">{go}</div>
          {arrows && <FloatingArrows>{arrows}</FloatingArrows>}
        </>
      ) : (
        <>
          {xp}
          {coach}
          <div className="rp-nav">
            {corner}
            <span className="rp-nav-gap" />
            {arrows}
          </div>
        </>
      )}
    </PuzzleLayout>
  )
}

/** A button's words, and fewer of them on a narrow phone, where the arrows need room between the buttons. */
const Words = ({ long, short }: { long: string; short: string }) => (
  <>
    <span className="mk-long">{long}</span>
    <span className="mk-short">{short}</span>
  </>
)

const SIDES = ['white', 'black'] as const

/** The pictures of the two who played. */
function useFaces(at?: MistakePuzzle) {
  const { account, username } = useAccount()
  const chesscom = at && !isLichessUrl(at.gameKey) && at.gameKey.includes('chess.com')
  const photos = usePlayerPhotos(chesscom ? [at.game.white, at.game.black] : [])
  return (c: Color) => at && <span className="mk-face">{c === at.color && username ? <AvatarFace account={account} /> : <Face url={photos[at.game[c].toLowerCase()]} name={at.game[c]} />}</span>
}

/** A phone's header, as Daily's: the page's name over the puzzle's ID, between Back and your XP. It opens how many wait, by type. */
function PhoneBar({ slot, id, onOpen }: { slot?: HTMLElement | null; id?: ReactNode; onOpen?: () => void }) {
  if (!slot) return null
  return createPortal(
    <button className="dp-bar mk-bar" onClick={onOpen} disabled={!onOpen} aria-haspopup="dialog">
      <strong>{MISTAKES_NAME}</strong>
      {id && (
        <small>
          {id}
          {onOpen && (
            <svg viewBox="0 0 24 24" aria-hidden>
              <path d="M6 9.5l6 6 6-6" />
            </svg>
          )}
        </small>
      )}
    </button>,
    slot,
  )
}

/**
 * Over the board, as wide as it: the puzzle's own ID, then the game it's from (who played whom, their ratings, how fast). It
 * opens how many wait, by type. How fast it was is a pill beside it. Phones: the ID is in the header, and over the board the two who
 * played, with crossed swords and the time between them.
 */
function MistakeKey({ left, at, ids, headerSlot, open, onOpen, onClose }: { headerSlot?: HTMLElement | null; left: MistakePuzzle[]; at?: MistakePuzzle; ids?: string[]; open: boolean; onOpen: () => void; onClose: () => void }) {
  const code = usePuzzleCode(at?.game[at.color] ?? '')
  const phone = useMediaQuery('(max-width: 1140px)')
  const time = at?.game.time && formatTimeControl(at.game.time)
  const id = at && code && `#${code}${puzzleNumber(ids, at.id)}`
  const face = useFaces(at)
  const speed = !phone && time && <SpeedIcon speed={speedOf(time, isLichessUrl(at.gameKey) ? 'lichess' : 'chesscom')} time={time} />
  const elo = { white: at?.game.whiteElo, black: at?.game.blackElo }
  return (
    <>
      {phone ? (
        <>
          <PhoneBar slot={headerSlot} id={id || (at ? '\u00a0' : 'Your puzzles')} onOpen={onOpen} />
          {at && (
            <div className="mk-facts">
              {SIDES.map((c) => (
                <Fragment key={c}>
                  {c === 'black' && (
                    <div className="mk-vs">
                      {SWORDS}
                      {time && <span>{time}</span>}
                    </div>
                  )}
                  <div className={`mk-who ${c}`}>
                    {face(c)}
                    <span>
                      <b>{at.game[c]}</b>
                      {elo[c] && <small>{elo[c]}</small>}
                    </span>
                  </div>
                </Fragment>
              ))}
            </div>
          )}
        </>
      ) : (
        <>
          <button className="mk-key" onClick={onOpen} aria-haspopup="dialog" title="Your puzzles">
            {at && (
              <span className="mk-faces" aria-hidden>
                {SIDES.map((c) => (
                  <Fragment key={c}>{face(c)}</Fragment>
                ))}
              </span>
            )}
            <span className="mk-name">
              <strong>{MISTAKES_NAME}</strong>
              {id && (
                <>
                  ·<b>{id}</b>
                </>
              )}
            </span>
            {at && (
              <span className="mk-game">
                <b>{at.game.white}</b>
                {elo.white && <small>{elo.white}</small>}
                <em>vs</em>
                <b>{at.game.black}</b>
                {elo.black && <small>{elo.black}</small>}
              </span>
            )}
            <svg className="mk-down" viewBox="0 0 24 24" aria-hidden>
              <path d="M6 9.5l6 6 6-6" />
            </svg>
          </button>
          {time && (
            <span className="mk-time">
              {speed}
              {time}
            </span>
          )}
        </>
      )}
      {open && (
        <WindowDialog title="Your puzzles" className="mk-dialog" onClose={onClose}>
          <ul className="mk-types">
            {MISTAKE_TYPES.map((type) => {
              const count = left.filter((m) => m.type === type).length
              return (
                <li key={type} className={count ? '' : 'none'}>
                  <span>{MISTAKE_NAMES[type]}</span>
                  <b>{countText(count)}</b>
                  <small>{count === 1 ? 'puzzle' : 'puzzles'}</small>
                </li>
              )
            })}
          </ul>
        </WindowDialog>
      )}
    </>
  )
}

type Engine = ReturnType<typeof useEngine>['engine']

/** The engine as a line search: its best line, White POV. */
const searchWith =
  (engine: NonNullable<Engine>): LineSearch =>
  async (fen, { depth, movetime, fresh, multiPv = 1, signal }) => {
    const r = await engine.analyze({ fen, multiPv, depth, movetime, fresh, signal })
    const line = r?.lines[0]
    return line ? { score: line.score, pv: line.pv, depth: r.depth, second: r.lines[1]?.score } : null
  }

interface MistakeSolverProps {
  /** Changes with every step through the queue (a mistake can come round again): the board starts afresh. */
  turn: string
  mistake: MistakePuzzle
  /** The one after it, worked out while you look at this one's answer. */
  upcoming?: MistakePuzzle
  /** There are others waiting. */
  more: boolean
  /** How many wait, and their types: in the card, or on a phone in the page bar (`headerSlot`). */
  number: ReactNode
  headerSlot?: HTMLElement | null
  engine: Engine
  settings: Settings
  /** The engine found nothing plain to win in this one. */
  onDrop: (id: string) => void
  onSolved: () => void
  /** It's a puzzle after all: it gets its number. */
  onReady: () => void
  /** You left it finished, and came back. */
  back: LeftAt | null
  /** On to the next one; an unsolved one goes to the back of the queue. */
  onNext: (solved: boolean) => void
  onOpenGame: () => void
}

/** From here up a mate is technique: found in your own time, not to the move. */
const LONG_MATE = 5

/** The puzzle in a word or two, once it's over. */
const doneHead = (plan: LinePlan | null) => (plan?.kind === 'mate' ? 'Checkmate' : plan?.kind === 'endgame' ? (plan.goal === 'win' ? 'Still winning' : 'Draw held') : plan?.theme || `You win ${plan?.wins ?? 'material'}`)

type Phase = 'planning' | 'story' | 'playing' | 'checking' | 'wrong' | 'slower' | 'reply' | 'solved' | 'shown'

/**
 * One of your mistakes as a puzzle: your move plays with its verdict and goes back, then it's your turn. A missed mate is
 * played out to the mate and a missed tactic to the piece it wins, the board answering each of your moves.
 */
function MistakeSolver({ turn, mistake, back, upcoming, more, number, headerSlot, engine, settings, onDrop, onSolved, onReady, onNext, onOpenGame }: MistakeSolverProps) {
  useAwake(true, LEFT_ALONE_MS)
  const phone = useMediaQuery('(max-width: 1140px)')
  const [plan, setPlan] = useState<LinePlan | null>(() => back?.plan ?? cachedPlan(mistake.id) ?? null)
  const [phase, setPhase] = useState<Phase>(() => back?.phase ?? (plan ? 'story' : 'planning'))
  // The story first: whether your move is on the board yet.
  const [storyPlayed, setStoryPlayed] = useState(false)
  // The moves on the board after the start position: yours and the replies.
  const [line, setLine] = useState<string[]>(back?.line ?? [])
  // A move that didn't do, on the board for a moment.
  const [tried, setTried] = useState<string | null>(null)
  // What they'd answer it with.
  const [answered, setAnswered] = useState<string | undefined>()
  // A move was shown rather than found: the mistake comes round again.
  const [shown, setShown] = useState(false)
  // You've had a go: a hint taken or a try that didn't do. Only then can you skip it, as Rated.
  const [stuck, setStuck] = useState(false)
  // Hint's piece is marked: at which move of the line.
  const [hint, setHint] = useState<number | null>(null)
  const [viewPly, setViewPly] = useState<number | null>(null)
  const [flipped, setFlipped] = useState(false)
  const work = useRef<AbortController | null>(null)
  // Searches still running for this mistake are dropped when it goes.
  useEffect(() => () => work.current?.abort(), [turn])
  const search = useMemo(() => (engine ? searchWith(engine) : null), [engine])

  const real = Boolean(plan && plan.kind !== 'none')
  useEffect(() => {
    if (real) onReady()
    // Once, as the puzzle's worked out.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [real])

  // Work the puzzle out when it opens (the board waits; a second or two).
  useEffect(() => {
    if (plan || !search) return
    const ctrl = new AbortController()
    work.current = ctrl
    void planMistake(mistake, search, ctrl.signal).then((p) => {
      if (!p || ctrl.signal.aborted) return
      if (p.kind === 'none') return onDrop(mistake.id)
      setPlan(p)
      setPhase('story')
    })
    return () => ctrl.abort()
  }, [plan, search, mistake])

  // Your move: an arrow first, then played with its verdict, then taken back, and it's your turn.
  useEffect(() => {
    if (phase !== 'story') return
    const t = setTimeout(() => (storyPlayed ? setPhase('playing') : setStoryPlayed(true)), storyPlayed ? (plan?.allowed ? 2800 : 1700) : 700)
    return () => clearTimeout(t)
  }, [phase, storyPlayed, plan?.allowed])

  // A move that didn't do goes back after a moment.
  useEffect(() => {
    if (phase !== 'wrong' && phase !== 'slower') return
    setStuck(true)
    const t = setTimeout(() => {
      setTried(null)
      setPhase('playing')
    }, 1100)
    return () => clearTimeout(t)
  }, [phase])

  const done = phase === 'solved' || phase === 'shown'
  // While you read the answer, the next mistake is worked out (a new search would stop it, so not before).
  useEffect(() => {
    if (!done || !upcoming || !search || cachedPlan(upcoming.id)) return
    const ctrl = new AbortController()
    void planMistake(upcoming, search, ctrl.signal).then((p) => p?.kind === 'none' && onDrop(upcoming.id))
    return () => ctrl.abort()
  }, [done, upcoming, search])

  const shownMoves = useMemo(() => (phase === 'story' ? (storyPlayed ? [mistake.played] : []) : tried ? [...line, tried] : line), [phase, mistake.played, storyPlayed, line, tried])
  const { fens, tree } = useMemo(() => walk(mistake.fen, shownMoves), [mistake.fen, shownMoves])
  const lastPly = fens.length - 1
  const ply = viewPly ?? lastPly
  const node = mainline(tree)[ply]
  useMoveSounds(tree, node, settings.soundVolume, false)

  const finish = (wasShown: boolean) => {
    if (wasShown) return setPhase('shown')
    setPhase('solved')
    playSound('success', settings.soundVolume)
    onSolved()
    logUse('puzzle_solved', 'mistake')
  }

  /** A search for this mistake (undefined if it was dropped as the mistake moved on; null without an engine). */
  const searchHere = async (fen: string, multiPv = 1) => {
    if (!search) return null
    const ctrl = new AbortController()
    work.current = ctrl
    // Capped in time as well: a queen ending full of checks can take seconds to reach the depth.
    const r = await search(fen, { depth: 16, movetime: 1500, multiPv, signal: ctrl.signal })
    return ctrl.signal.aborted ? undefined : r
  }

  /**
   * After your move (`moves` ends on it): finished, or the engine's best reply comes and you go on. A line that has
   * run out (the engine's line can be short) is searched on from where it stands.
   */
  const carryOn = async (p: LinePlan, moves: string[], wasShown: boolean) => {
    const after = new Chess(mistake.fen)
    for (const m of moves) after.move(toMove(m))
    setLine(moves)
    if (after.isGameOver() || (p.kind === 'tactic' && moves.length >= p.moves.length)) return finish(wasShown)
    if (p.kind === 'endgame') return goOn(p, moves, after, wasShown)
    let next = p
    // A mate needs your next move in the line too: it's counted against.
    if (moves.length + 1 >= p.moves.length) {
      setPhase('checking')
      const r = await searchHere(after.fen())
      if (r === undefined) return
      const mate = r && mateFor(r.score, mistake.color)
      // The engine sees no mate from here after all, or has no reply: what you found stands.
      if (!r?.pv.length || (p.kind === 'mate' && !mate)) return finish(wasShown)
      if (p.kind === 'mate') next = { ...p, mateIn: Math.ceil(moves.length / 2) + mate!, moves: [...moves, ...r.pv.slice(0, 2 * mate!)] }
      setPlan(next)
    }
    answer(moves, next.moves[moves.length])
  }

  /** Their reply, a moment after your move; then it's your turn again. */
  const answer = (moves: string[], reply: string) => {
    setPhase('reply')
    setTimeout(() => {
      setLine([...moves, reply])
      setPhase('playing')
    }, 450)
  }

  /** An endgame goes on while their best reply leaves you one move again that keeps it. */
  const goOn = async (p: LinePlan, moves: string[], after: Chess, wasShown: boolean) => {
    if (Math.ceil(moves.length / 2) >= MAX_ENDGAME) return finish(wasShown)
    setPhase('checking')
    const theirs = await searchHere(after.fen())
    if (theirs === undefined) return
    const reply = theirs?.pv[0]
    if (!reply) return finish(wasShown)
    after.move(toMove(reply))
    const here = after.isGameOver() ? null : await searchHere(after.fen(), 2)
    if (here === undefined) return
    if (!here?.second || !keeps(p.goal!, here.score, mistake.color) || keeps(p.goal!, here.second, mistake.color)) return finish(wasShown)
    setPlan({ ...p, moves: [...moves, reply, here.pv[0]] })
    answer(moves, reply)
  }

  const onMove = async (m: { from: string; to: string; promotion?: string }) => {
    if (phase !== 'playing' || !plan || viewPly !== null) return
    const uci = m.from + m.to + (m.promotion ?? '')
    const at = line.length
    const moves = [...line, uci]
    if (uci === plan.moves[at]) {
      return void carryOn(plan, moves, shown)
    }
    const after = new Chess(mistake.fen)
    for (const x of moves) after.move(toMove(x))
    if (after.isCheckmate()) {
      return void carryOn(plan, moves, shown)
    }
    setTried(uci)
    setPhase('checking')
    let r: Awaited<ReturnType<LineSearch>> | undefined = after.isDraw() ? { score: { type: 'cp', value: 0 }, pv: [], depth: 0 } : null
    if (!r) r = await searchHere(after.fen())
    if (r === undefined) return
    setAnswered(r?.pv[0])
    // The bar for this move: the best you had where you stand. The first is the plan's (searched deeper); later on,
    // the position has moved on, so it's searched the same way as your move.
    let bar = plan.score
    if (at > 0 && plan.kind === 'tactic') {
      const before = new Chess(mistake.fen)
      for (const x of line) before.move(toMove(x))
      const here = await searchHere(before.fen())
      if (here === undefined) return
      if (here) bar = here.score
    }
    if (!r) {
      setTried(null)
      setPhase('playing')
      return
    }
    const bad = () => {
      playSound('fail', settings.soundVolume)
      setPhase('wrong')
    }
    if (plan.kind === 'mate') {
      const mate = mateFor(r.score, mistake.color)
      // Your moves left to the mate, this one included.
      const left = plan.mateIn! - at / 2
      if (!mate) return bad()
      // A long one needn't be the quickest: any move that keeps the mate goes on.
      if (mate > (plan.mateIn! > LONG_MATE ? left : left - 1)) {
        playSound('fail', settings.soundVolume)
        return setPhase('slower')
      }
      const next = { ...plan, mateIn: at / 2 + 1 + mate, moves: [...moves, ...r.pv.slice(0, 2 * mate)] }
      setPlan(next)
      setTried(null)
      return void carryOn(next, moves, shown)
    }
    if (plan.kind === 'endgame') {
      if (!keeps(plan.goal!, r.score, mistake.color)) return bad()
      const next = { ...plan, moves }
      setPlan(next)
      setTried(null)
      return void carryOn(next, moves, shown)
    }
    if (!acceptable(bar, r.score, mistake.color)) return bad()
    // Another way in counts if it wins material too; a good move that wins nothing goes back.
    const { end, gain } = tacticEnd(mistake.fen, mistake.color, [...moves, ...r.pv])
    if (end < at) {
      playSound('fail', settings.soundVolume)
      return setPhase('slower')
    }
    setTried(null)
    const next: LinePlan = { ...plan, gain, rest: [...moves, ...r.pv].slice(end + 1, end + 4), moves: [...moves, ...r.pv].slice(0, end + 1) }
    setPlan(next)
    void carryOn(next, moves, shown)
  }

  const hinted = phase === 'playing' && viewPly === null && hint === line.length
  /** Hint: the piece to move, then the move itself. */
  const onHint = () => {
    setStuck(true)
    if (hinted || !plan?.moves[line.length]) void show()
    else setHint(line.length)
  }

  /** The next move, played for you: the mistake comes round again. */
  const show = async () => {
    if (phase !== 'playing' || !plan) return
    setViewPly(null)
    let move = plan.moves[line.length]
    if (!move) {
      // Off the engine's line (you found another way): its best move from here.
      const here = new Chess(mistake.fen)
      for (const x of line) here.move(toMove(x))
      setPhase('checking')
      const r = await searchHere(here.fen())
      if (r === undefined) return
      move = r?.pv[0] ?? ''
      if (!move) return setPhase('playing')
    }
    setShown(true)
    void carryOn(plan, [...line, move], true)
  }

  const step = useCallback(
    (to: 'first' | 'prev' | 'next' | 'last') => {
      if (tried) return
      const target = to === 'first' ? 0 : to === 'last' ? lastPly : to === 'prev' ? ply - 1 : ply + 1
      setViewPly(target >= lastPly ? null : Math.max(0, target))
    },
    [tried, lastPly, ply],
  )
  const flip = useCallback(() => setFlipped((f) => !f), [])
  useStepKeys(step, flip)

  const orientation: Color = flipped ? (mistake.color === 'white' ? 'black' : 'white') : mistake.color
  const yourMoves = Math.ceil(line.length / 2)
  const best = plan?.moves[0] ?? mistake.best
  const multi = plan && plan.moves.length > 1
  // The solution told, from the line as it's gone (you may have found another way): the steps you've played, all once it's over.
  const solution = useMemo(() => {
    if (!plan || plan.kind === 'endgame' || plan.kind === 'none') return []
    const moves = done ? line : [...line, ...plan.moves.slice(line.length)]
    const steps = tellLine(mistake.fen, moves)
    return done ? steps : moves.length < 9 ? steps.slice(0, yourMoves) : []
  }, [plan, done, line, mistake.fen, yourMoves])
  const head = plan ? lineGoal(plan) : engine ? 'Looking at your move' : 'Starting the engine'
  const opening = plan ? [storyLine(plan, mistake), tipLine(plan, mistake.id, mistake.fen)] : []
  // Once it's over: the moves told, or for an endgame why the move holds.
  const over = plan?.kind === 'endgame' ? { notes: [plan.why!, othersLine(plan.goal, mistake.id)] } : { steps: solution }
  const left = plan?.kind === 'mate' ? plan.mateIn! - yourMoves : 0
  const told: Told =
    phase === 'solved' || phase === 'shown'
      ? { head: doneHead(plan), tone: phase === 'solved' ? 'good' : '', ...over, won: plan ? closingLine(plan, mistake.id, mistake.fen, line, solution.length > 3) : '' }
      : phase === 'wrong'
        ? { head: 'Not that one', tone: 'bad', notes: plan && tried ? [wrongLine(plan, mistake.id, fens[lastPly - 1], tried, answered)] : [], steps: solution }
        : phase === 'slower'
          ? { head: plan?.kind === 'mate' ? 'A slower mate' : 'Good, but not it', tone: 'bad', notes: [plan?.kind === 'mate' ? 'That mates too. There’s a quicker one.' : `It’s a fine move, but you can win ${plan?.wins}.`], steps: solution }
          : {
              head: yourMoves > 0 && left > 0 ? `Mate in ${left}` : head,
              // What you played first; where to look once it's your turn. Your moves take their place as you find them.
              notes: hinted ? [hintLine(fens[lastPly], plan!.moves[line.length])] : phase === 'planning' || solution.length ? [] : phase === 'story' ? opening.slice(0, storyPlayed ? 1 : 0) : opening,
              steps: solution,
              turn: plan ? mistake.color : undefined,
            }
  // The coach's face goes with it: your go, a hint, a right move, a miss, and how it ended.
  const first = line.length < 2
  const now: Beat | null =
    phase === 'wrong' || phase === 'slower'
      ? line.length ? 'missed' : 'stumped'
      : phase === 'solved'
        ? stuck ? 'after' : 'solved'
        : phase === 'shown'
          ? 'after'
          : phase === 'reply'
            ? first || stuck ? 'right' : 'again'
            : hinted ? 'hint' : null
  const [was, setWas] = useState<Beat | null>(null)
  const [beat, setBeat] = useState<Cue>({ what: back ? 'after' : 'new', n: 0 })
  if (now !== was) {
    setWas(now)
    if (now) setBeat((b) => ({ what: now, n: b.n + 1 }))
  }
  const wrong = phase !== 'story' && phase !== 'checking' && Boolean(tried)
  // The move you played, as its verdict: before the story plays it, and while you look for a better one.
  const yourMistake: DrawShape = { orig: mistake.played.slice(0, 2) as Key, dest: mistake.played.slice(2, 4) as Key, brush: `verdict-${mistake.cls}` }
  const shapes: DrawShape[] = hinted
    ? [{ orig: plan!.moves[line.length].slice(0, 2) as Key, brush: 'suggest' }]
    : phase === 'shown' && !multi
      ? [{ orig: best.slice(0, 2) as Key, dest: best.slice(2, 4) as Key, brush: 'best' }]
      : (phase === 'story' && !storyPlayed) || (phase === 'playing' && line.length === 0 && viewPly === null)
        ? [yourMistake]
        : []

  const arrows = (
    <span className="rp-steps">
      <HoldButton className="icon-btn rp-step" onStep={() => step('prev')} disabled={ply === 0} aria-label="Previous move" title="Previous move (←)">
        <NavIcon name="prev" />
      </HoldButton>
      <HoldButton className="icon-btn rp-step" onStep={() => step('next')} disabled={ply >= lastPly} aria-label="Next move" title="Next move (→)">
        <NavIcon name="next" />
      </HoldButton>
    </span>
  )

  const glow = <i className={`rp-glow ${settings.animation === 'none' ? 'still' : ''}`} aria-hidden />
  const nextLabel = more ? 'Next puzzle' : phase === 'solved' ? 'Done' : 'Try again'
  const leave = (go: () => void) => () => {
    if (plan && (phase === 'solved' || phase === 'shown')) leftAt = { mistake, plan, phase, line }
    go()
  }
  const playOut = done && canPlayOut(fens[ply]) && (
    <button className={phone ? 'rp-btn' : 'rp-cassie'} onClick={leave(() => playItOut(fens[ply], orientation))} aria-label="Play against computer" title={phone ? 'Play this position on against the computer' : undefined}>
      {phone ? (
        <CassieFace />
      ) : (
        <span className="rp-cassie-key">
          <CassieFace />
          <span className="rp-cassie-words">
            <span>Play against computer</span>
          </span>
        </span>
      )}
    </button>
  )
  const skip = !done && more && stuck && (
    <button className={phone ? 'rp-btn rp-skip-btn' : 'rp-cassie'} onClick={() => onNext(false)} disabled={phase === 'checking'}>
      {phone ? 'Skip' : <span className="rp-cassie-key rp-skip-key">Skip</span>}
    </button>
  )
  // One pill, as Rated's: Hint at the left while you look (the piece, then Show the move), sliding to the right end into Next mistake once it's
  // over, with Analyse springing in where it was.
  const go = (
      <div className="rp-go mk-go-next">
        {done && phone && glow}
        {done && phone && (
          <span className="rp-go-acts">
            <button className="rp-btn rp-analyse" onClick={leave(onOpenGame)} title="Try other moves with the engine, in the whole game">
              <NavItemIcon item={ANALYSE} />
              <span>Analyse</span>
            </button>
            {playOut}
          </span>
        )}
        <button
          className={`rp-morph ${done ? 'next' : hinted ? 'wide' : ''}`}
          onClick={done ? () => onNext(phase === 'solved') : onHint}
          disabled={!done && (phase !== 'playing' || viewPly !== null)}
          aria-label={done ? nextLabel : hinted ? 'Show the move' : 'Hint'}
          title={done ? undefined : hinted ? 'Plays the next move for you. This one comes round again.' : 'Shows the piece to move.'}
        >
          <span className="rp-morph-from" aria-hidden>
            <PuzzleIcon name="hint" />
            {hinted ? <Words long="Show the move" short="Show" /> : 'Hint'}
          </span>
          <span className="rp-morph-to" aria-hidden>
            {nextLabel}
          </span>
        </button>
        {phone && skip && <span className="rp-go-end">{skip}</span>}
      </div>
  )

  return (
    <MistakePage
      board={
        <Board
          key={turn}
          fen={fens[ply]}
          orientation={orientation}
          lastMove={lastMoveOf(node)}
          shapes={shapes}
          theme={settings.boardTheme}
          coordinates={settings.coordinates}
          onMove={(m) => void onMove(m)}
          locked={phase !== 'playing' || viewPly !== null}
          wrong={ply === lastPly && wrong}
          verdict={phase === 'story' && storyPlayed ? mistake.cls : undefined}
        />
      }
      told={told}
      happy={phase === 'solved'}
      beat={beat}
      moodKey={`${turn}:${phase === 'solved' || phase === 'wrong' ? phase : ''}:${storyPlayed}`}
      go={go}
      number={number}
      headerSlot={headerSlot}
      corner={
        done ? (
          <>
            <button className="rp-cassie mk-analyse" onClick={leave(onOpenGame)} aria-label="Analyse">
              <span className="rp-cassie-key">
                <NavItemIcon item={ANALYSE} />
                <span className="rp-cassie-words">
                  <span>Analyse</span>
                </span>
              </span>
            </button>
            {playOut}
          </>
        ) : (
          skip
        )
      }
      arrows={arrows}
    />
  )
}
