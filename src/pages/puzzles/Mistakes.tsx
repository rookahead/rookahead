import type { DrawShape } from '@lichess-org/chessground/draw'
import { HoldButton } from '../../components/HoldButton'
import type { Key } from '@lichess-org/chessground/types'
import { Chess } from 'chess.js'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Board } from '../../components/Board'
import { ClassIcon } from '../../components/ClassIcon'
import { CoachFace } from '../../components/CoachFace'
import { Link } from '../../components/Link'
import { OpenGameDialog } from '../../components/LoadGameDialog'
import { NavIcon } from '../../components/NavIcons'
import { PuzzleIcon } from '../../components/PuzzleIcons'
import { NavItemIcon } from '../../components/Sidebar'
import { TypedLine } from '../../components/TypedLine'
import { XpStrip } from '../../components/Xp'
import { useEngine } from '../../hooks/useEngine'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { useMoveSounds } from '../../hooks/useMoveSounds'
import { LEFT_ALONE_MS, useAwake } from '../../lib/awake'
import { CLASS_INFO } from '../../lib/classify'
import { verdictWords } from '../../lib/commentary'
import { explainMove, playSteps, type CoachFacts, type ExplainInput, type Explanation } from '../../lib/explain'
import { inWords } from '../../lib/explainWords'
import type { RookMood } from '../../lib/coach'
import type { Color } from '../../lib/evaluation'
import { formatDay } from '../../lib/home'
import { cachedPlan, forcing, LINE_MOVES, lineGoal, lineSan, mateFor, MAX_LINE, onlyMove, planMistake, tacticEnd, type LinePlan, type LineSearch } from '../../lib/mistakeLine'
import { acceptable, loadMistakes, notCleared, type MistakePuzzle } from '../../lib/mistakes'
import { countText, MISTAKE_NAMES, MISTAKE_TYPES } from '../../lib/mistakeTypes'
import { KNIGHT } from '../../lib/nav'
import { canPlayOut, playItOut } from '../../lib/practice'
import { localDayNumber } from '../../lib/puzzles'
import { clearMistakes, recordMistakeSolved, RECENT_RESULTS, restoreMistakes, type PuzzleProgress } from '../../lib/puzzleStore'
import { writeSession } from '../../lib/session'
import type { Settings } from '../../lib/settings'
import { decodeShare, fromSharedGame } from '../../lib/share'
import { playSound } from '../../lib/sound'
import { mainline, mainlineToPgn } from '../../lib/tree'
import type { Score } from '../../lib/uci'
import { logUse } from '../../lib/usage'
import { CassieFace, EmptyBoard, evalText, lastMoveOf, PuzzleLayout, SettingsMenu, sideName, toMove, usePresence, useStepKeys, walk, type Tone, type Update, type ViewProps } from './shared'

/** One of this visit's mistakes, once it's over: fixed, or shown. */
interface Visit {
  key: string
  san: string
  won: boolean
}

export function MistakesView({ progress, update, settings, updateSettings, headerSlot, onOpenAnalysis }: ViewProps) {
  const [queue, setQueue] = useState<MistakePuzzle[] | null>(null)
  // Counts moves through the queue, so a mistake that comes round again starts afresh.
  const [round, setRound] = useState(0)
  const solvedAtStart = useRef(progress.mistakesSolved)
  useEffect(() => {
    void loadMistakes(solvedAtStart.current).then(setQueue)
  }, [])
  const { engine, status } = useEngine('lite', { threads: 1, hashMb: 16 })
  const [loadOpen, setLoadOpen] = useState(false)
  const [visit, setVisit] = useState<Visit[]>([])
  const phone = useMediaQuery('(max-width: 1140px)')
  const [typesOpen, setTypesOpen] = useState(false)
  const closeTypes = useCallback(() => setTypesOpen(false), [])
  const typesShown = usePresence(typesOpen, 140)
  // What was on the board as the list of types opened: it stays till the list closes, whatever you clear meanwhile.
  const [held, setHeld] = useState<{ mistake?: MistakePuzzle } | null>(null)
  const day = localDayNumber(new Date())
  const fixedToday = progress.today?.day === day ? progress.today.mistakes : 0

  if (!queue) {
    return (
      <MistakePage
        board={<EmptyBoard settings={settings} bare />}
        turn="Fix your mistakes"
        line="Finding your mistakes…"
        moodKey="mistakes-loading"
        go={
          <div className="rp-go">
            <button className="rp-morph" disabled>
              <span className="rp-morph-from">Why?</span>
            </button>
          </div>
        }
      />
    )
  }
  const waiting = queue.filter((m) => notCleared(m, progress.mistakesCleared))
  const mistake = typesShown && held ? held.mistake : waiting[0]
  const number = queue.length > 0 && (
    <MistakeNumber
      // One you've just fixed stays in the queue until Next.
      mistakes={queue.filter((m) => !progress.mistakesSolved.includes(m.id))}
      progress={progress}
      update={update}
      open={typesOpen}
      shown={typesShown}
      onToggle={() => {
        if (!typesOpen) setHeld({ mistake })
        setTypesOpen(!typesOpen)
      }}
      onClose={closeTypes}
    />
  )
  if (!mistake) {
    const caughtUp = progress.mistakesSolved.length > 0 || queue.length > 0
    return (
      <MistakePage
        board={<EmptyBoard settings={settings} />}
        turn={caughtUp ? 'All caught up' : 'No mistakes yet'}
        tone={caughtUp ? 'good' : ''}
        line="Review a game and your mistakes turn into puzzles here."
        happy={caughtUp}
        moodKey="mistakes-empty"
        go={
          <div className="rp-go">
            <Link to="/play" className="rp-morph wide mk-play">
              <span className="rp-morph-from">Play a game</span>
            </Link>
            <button className="rp-morph next" onClick={() => setLoadOpen(true)}>
              <span className="rp-morph-to">Load a game</span>
            </button>
            <OpenGameDialog open={loadOpen} onClose={() => setLoadOpen(false)} settings={settings} updateSettings={updateSettings} onOpenAnalysis={onOpenAnalysis} />
          </div>
        }
        card={
          <section className="rp-score mk-card" aria-label="Your mistakes">
            <div className="rp-score-top">
              <strong className="puzzle-num">{progress.mistakesSolved.length.toLocaleString('en-US')}</strong>
              <span className="mk-count">{progress.mistakesSolved.length === 1 ? 'mistake fixed' : 'mistakes fixed'}</span>
            </div>
            {!phone && (
              <div className="mk-foot">
                {number || <span>Nothing waiting</span>}
                <span>
                  <b>{fixedToday}</b> fixed today
                </span>
              </div>
            )}
          </section>
        }
        top={phone && number && headerSlot && createPortal(number, headerSlot)}
        pills={visit.length > 0 && <VisitPills visit={visit} waiting={false} />}
      />
    )
  }
  return (
    <MistakeSolver
      // A fresh solver per step through the queue: nothing from the last mistake (its moves) carries over.
      key={`${mistake.id}/${round}`}
      turn={`${mistake.id}/${round}`}
      mistake={mistake}
      upcoming={waiting.find((m) => m.id !== mistake.id)}
      more={waiting.some((m) => m.id !== mistake.id)}
      number={number}
      headerSlot={headerSlot}
      fixedToday={fixedToday}
      visit={visit}
      engine={status?.state === 'ready' ? engine : null}
      settings={settings}
      onSolved={() => update((p) => recordMistakeSolved(p, mistake.id, day))}
      onDone={(won) => setVisit((v) => [...v, { key: `${mistake.id}/${round}`, san: mistake.playedSan, won }])}
      onNext={(solved) => {
        setRound((r) => r + 1)
        setHeld(null)
        setQueue((q) => {
          const rest = q?.filter((m) => m.id !== mistake.id)
          return rest && !solved ? [...rest, mistake] : (rest ?? q)
        })
      }}
      onOpenGame={async () => {
        const shared = await decodeShare(mistake.token)
        if ('error' in shared) return
        const { tree, headers, evals } = fromSharedGame(shared)
        // The position before the mistake: the id ends with the move's index in the main line.
        const index = Number(mistake.id.slice(mistake.id.lastIndexOf('#') + 1))
        writeSession({ pgn: mainlineToPgn(tree, headers), orientation: shared.orientation, currentPly: index, evals, classes: shared.review?.classes })
        onOpenAnalysis()
      }}
    />
  )
}

/**
 * The page, as Rated's: the coach over the board (whose move it is, or how it went, over its line); beside the board
 * no panel: the pill row level with the board's top, the mistake's card, the coach's note, and the move arrows at the
 * board's foot; this visit's mistakes under the board. Phones: the cards and the pills under the board, the pill row
 * and the arrows at the foot.
 */
function MistakePage(props: { board: ReactNode; turn: string; tone?: string; line: string; happy?: boolean; moodKey: string; go: ReactNode; card?: ReactNode; note?: ReactNode; pills?: ReactNode; arrows?: ReactNode; top?: ReactNode }) {
  const { board, turn, tone = '', line, happy = false, moodKey, go, card, note, pills, arrows, top } = props
  const phone = useMediaQuery('(max-width: 1140px)')
  return (
    <PuzzleLayout
      className="puzzle-rated puzzle-mistakes"
      head={null}
      bare
      above={
        <header className="home-top start-coach rp-coach" role="status">
          <div className="home-coach">
            <span className="home-coach-face">
              <CoachFace happy={happy} moodKey={`${moodKey}:${line}`} />
            </span>
            <div className="home-welcome">
              <p className={`rp-turn ${tone}`}>{turn}</p>
              <h1 aria-label={line}>
                <TypedLine text={line} />
              </h1>
            </div>
          </div>
        </header>
      }
      below={!phone && pills}
      board={board}
    >
      {phone ? (
        <>
          {top}
          <div className="rp-under-board">
            {card}
            {note}
            {pills}
          </div>
          <div className="rp-bar-foot">
            {go}
            {arrows}
          </div>
        </>
      ) : (
        <>
          <div className="rp-top" />
          {go}
          {card}
          {note}
          {arrows && (
            <div className="rp-nav">
              <span className="rp-nav-gap" />
              {arrows}
            </div>
          )}
        </>
      )}
    </PuzzleLayout>
  )
}

/**
 * How many mistakes wait, big, as a button: it opens them by type, each with Clear for the ones you don't want to
 * practise (Undo brings them back). Games you review later still bring theirs.
 */
function MistakeNumber({ mistakes, progress, update, open, shown, onToggle, onClose }: { mistakes: MistakePuzzle[]; progress: PuzzleProgress; update: Update; open: boolean; shown: boolean; onToggle: () => void; onClose: () => void }) {
  const left = mistakes.filter((m) => notCleared(m, progress.mistakesCleared))
  const label = `${left.length.toLocaleString('en-US')} ${left.length === 1 ? 'mistake' : 'mistakes'} to go`
  return (
    <>
      <button className="mk-number" onClick={onToggle} aria-expanded={open} aria-haspopup="dialog" aria-label={label}>
        <b>{countText(left.length)}</b>
        <span>to go</span>
        <i>
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d="M6 9l6 6 6-6" />
          </svg>
        </i>
      </button>
      {shown && (
        <SettingsMenu open={open} onClose={onClose} label={label}>
          <ul className="mk-types">
            {MISTAKE_TYPES.map((type) => {
              const all = mistakes.filter((m) => m.type === type)
              const count = left.filter((m) => m.type === type).length
              return (
                <li key={type} className={count ? '' : 'none'}>
                  <span>{MISTAKE_NAMES[type]}</span>
                  <b>{countText(count)}</b>
                  {all.length > 0 && (
                    <button
                      onClick={() =>
                        update((p) =>
                          count
                            ? clearMistakes(
                                p,
                                type,
                                all.map((m) => m.gameKey),
                                Date.now(),
                              )
                            : restoreMistakes(p, type, Date.now()),
                        )
                      }
                      aria-label={`${count ? 'Clear' : 'Undo clearing'} ${MISTAKE_NAMES[type]}`}
                    >
                      {count ? 'Clear' : 'Undo'}
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        </SettingsMenu>
      )}
    </>
  )
}

/** This visit's mistakes under the board, oldest first: the move you'd played, in the board's blue once fixed and red
 * once shown; the one on the board waits as the lilac pill. */
function VisitPills({ visit, waiting }: { visit: Visit[]; waiting: boolean }) {
  const shown = visit.slice(-(waiting ? RECENT_RESULTS - 1 : RECENT_RESULTS))
  return (
    <ol className="rp-recent mk-pills" aria-label="Your mistakes this visit">
      {shown.map((v) => (
        <li key={v.key} className={v.won ? 'won' : 'lost'}>
          <span title={`${v.san} · ${v.won ? 'Fixed' : 'Shown'}`}>{v.san}</span>
        </li>
      ))}
      {waiting && <li className="now" aria-label="This mistake" />}
    </ol>
  )
}

/** An eval from your side, to one decimal ("+4.2", "−0.2", "M3"). */
function yourEval(score: Score, color: Color): string {
  const v = color === 'white' ? score.value : -score.value
  if (score.type === 'mate') return v === 0 ? '#' : `${v < 0 ? '−' : ''}M${Math.abs(v)}`
  return `${v >= 0 ? '+' : '−'}${Math.abs(v / 100).toFixed(1)}`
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
  /** Mistakes fixed today, this one not yet counted. */
  fixedToday: number
  /** This visit's mistakes so far, each fixed or shown. */
  visit: Visit[]
  engine: Engine
  settings: Settings
  onSolved: () => void
  /** It's over: found (true) or shown (false). */
  onDone: (won: boolean) => void
  /** On to the next one; an unsolved one goes to the back of the queue. */
  onNext: (solved: boolean) => void
  onOpenGame: () => void
}

/** How long a puzzle runs, in plies: a tactic to the move that wins; a line as long as your moves are the only good ones. */
const lineLength = (p: LinePlan) => (p.kind === 'line' ? Infinity : p.moves.length)

const COUNT_WORDS: Record<number, string> = { 2: 'Two', 3: 'Three', 4: 'Four', 5: 'Five', 6: 'Six', 7: 'Seven', 8: 'Eight' }

type Phase = 'planning' | 'story' | 'why' | 'playing' | 'checking' | 'wrong' | 'slower' | 'reply' | 'solved' | 'shown'

/** The explainer's rows that are safe before the puzzle: what was threatened, what your move did, how it loses. */
const SPOILER_FREE = ['threat', 'move', 'loses']

/** How much of what your move allowed the story plays out (after your move). */
const STORY_PLIES = 4

/**
 * Why the move went wrong, without giving the answer away: what it did and what it let the other side do; for a
 * chance missed, only that there was one.
 */
/** Nothing Explain can put in words: how the move left the game, at least. */
const plainStory = (m: MistakePuzzle) => `That gives ${m.color === 'white' ? 'Black' : 'White'} the better game (${evalText(m.playedScore)}).`

function storyParts(f: CoachFacts | undefined, m: MistakePuzzle): string[] {
  const plain = plainStory(m)
  if (!f) return [plain]
  const lets = f.allows ? `Now ${f.allows}` : f.mates ? 'That allows mate.' : f.gives ? `That hands them ${f.gives}.` : null
  const parts = [f.own, lets].filter((x): x is string => Boolean(x))
  if (parts.length) return parts
  if (f.mate) return ['You had mate here, and missed it.']
  if (f.shot) return ['You had a winning shot here.']
  return [f.chance ? 'You missed something here.' : plain]
}

/**
 * Why the better move is better, said once it's found: what was missed, or the move and its point; without a point,
 * Explain's own "Better" row (the move, and where it leaves the game).
 */
function betterText(e: Explanation | null): string | null {
  const f = e?.coach
  if (f?.chance) return f.chance
  if (f?.better?.point) return `${f.better.move} ${f.better.point}${/[.!]$/.test(f.better.point) ? '' : '.'}`
  return e?.rows.find((r) => r.key === 'better')?.text ?? null
}

/** How a move you found went: the engine's own, or another that works. */
type Found = 'best' | 'good'

/**
 * One of your mistakes as a puzzle. A missed mate is played out to the mate and a missed tactic to the piece it wins,
 * the board answering each of your moves; anything else is one move that has to be Good or better.
 */
function MistakeSolver({ turn, mistake, upcoming, more, number, headerSlot, fixedToday, visit, engine, settings, onSolved, onDone, onNext, onOpenGame }: MistakeSolverProps) {
  useAwake(true, LEFT_ALONE_MS)
  const phone = useMediaQuery('(max-width: 1140px)')
  const [plan, setPlan] = useState<LinePlan | null>(() => cachedPlan(mistake.id) ?? null)
  const [phase, setPhase] = useState<Phase>(() => (plan ? 'story' : 'planning'))
  // The story first: how many of its moves (yours, then what it allowed) are on the board.
  const [storyAt, setStoryAt] = useState(0)
  // The moves on the board after the start position: yours and the replies.
  const [line, setLine] = useState<string[]>([])
  // A move that didn't do, on the board for a moment.
  const [tried, setTried] = useState<string | null>(null)
  const [wrongScore, setWrongScore] = useState<string | null>(null)
  const [found, setFound] = useState<Found | null>(null)
  // A move was shown rather than found: the mistake comes round again.
  const [shown, setShown] = useState(false)
  const [viewPly, setViewPly] = useState<number | null>(null)
  const [flipped, setFlipped] = useState(false)
  const work = useRef<AbortController | null>(null)
  // Searches still running for this mistake are dropped when it goes.
  useEffect(() => () => work.current?.abort(), [turn])
  const search = useMemo(() => (engine ? searchWith(engine) : null), [engine])

  // Work the puzzle out when it opens (the board waits; a second or two).
  useEffect(() => {
    if (plan || !search) return
    const ctrl = new AbortController()
    work.current = ctrl
    void planMistake(mistake, search, ctrl.signal).then((p) => {
      if (!p || ctrl.signal.aborted) return
      setPlan(p)
      setPhase('story')
    })
    return () => ctrl.abort()
  }, [plan, search, mistake])

  // A move that didn't do goes back after a moment.
  useEffect(() => {
    if (phase !== 'wrong' && phase !== 'slower') return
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
    void planMistake(upcoming, search, ctrl.signal)
    return () => ctrl.abort()
  }, [done, upcoming, search])

  // Why it was a mistake, from Explain: what the move did and allowed, what was missed, what was better.
  const input = useMemo<ExplainInput | null>(
    () =>
      plan?.why
        ? {
            fenBefore: mistake.fen,
            uci: mistake.played,
            san: mistake.playedSan,
            cls: mistake.cls,
            best: { pv: plan.why.best, score: plan.score },
            reply: plan.why.reply,
            threat: plan.why.threat,
          }
        : null,
    [plan?.why, plan?.score, mistake],
  )
  const explanation = useMemo(() => {
    if (!input) return null
    try {
      return explainMove(input)
    } catch {
      return null
    }
  }, [input])
  // The story: your move, then the line that punishes it (or, when it was a chance missed, the game's reply).
  const storyMoves = useMemo(() => {
    const punish = explanation?.lines.find((l) => l.from === 'after')?.uci ?? plan?.why?.reply.pv.slice(0, 1) ?? []
    return [mistake.played, ...punish.slice(0, STORY_PLIES)]
  }, [explanation, plan?.why, mistake.played])
  useEffect(() => {
    // Your move is shown first as an arrow, then played, its verdict spelled out, and it stops there: what it
    // allowed plays only when you ask why.
    const stop = phase === 'story' ? 1 : phase === 'why' ? storyMoves.length : 0
    if (storyAt >= stop) return
    const t = setTimeout(() => setStoryAt((n) => n + 1), storyAt === 0 ? 1400 : storyAt === 1 ? 700 : 900)
    return () => clearTimeout(t)
  }, [phase, storyAt, storyMoves.length])

  // The explainer: before you solve it, only what doesn't give the answer away (a chance missed is told after);
  // once it's over, all of it.
  const explainer = useMemo(() => {
    if (!explanation || !input) return null
    // Picked by the moves they name, then said in words, to the player.
    const words = (e: Explanation) => inWords(e, input, mistake.fen.split(' ')[1] === 'w' ? 'white' : 'black')
    // Once it's over, the card's message says what was better: under it, the lines to play through.
    if (done) return betterText(explanation) ? words({ ...explanation, rows: [] }) : words(explanation)
    if (phase !== 'why') return null
    // Nothing that names the answer: the better move's own rows, or any row that says the move.
    const answer = plan?.moves[0] ? new Chess(mistake.fen).move(toMove(plan.moves[0])).san.replace(/[+#]$/, '') : null
    // The card's message already says what the move did and what it let them do: the rows add only the rest.
    const said = storyParts(explanation.coach, mistake).join(' ') !== plainStory(mistake) ? ['move', 'loses'] : []
    const rows = explanation.rows.filter((r) => SPOILER_FREE.includes(r.key) && !said.includes(r.key) && !(answer && r.text.includes(answer)))
    const lines = explanation.lines.filter((l) => l.from === 'after')
    return rows.length || lines.length ? words({ ...explanation, rows, lines }) : null
  }, [explanation, input, done, phase, plan?.moves, mistake.fen])
  // A row pointed at draws on the board; a row clicked (or a line's Show) plays on it.
  const [pick, setPick] = useState<number | null>(null)
  const [explainPlay, setExplainPlay] = useState<{ steps: ReturnType<typeof playSteps>; at: number } | null>(null)
  useEffect(() => {
    setPick(null)
    setExplainPlay(null)
  }, [explainer])
  useEffect(() => {
    if (!explainPlay || explainPlay.at >= explainPlay.steps.length - 1) return
    const t = setTimeout(() => setExplainPlay((x) => x && { ...x, at: x.at + 1 }), explainPlay.at === 0 ? 350 : 800)
    return () => clearTimeout(t)
  }, [explainPlay])
  const explainView = explainPlay ? explainPlay.steps[explainPlay.at] : pick !== null ? explainer?.rows[pick]?.position : undefined

  const shownMoves = useMemo(() => (phase === 'story' || phase === 'why' ? storyMoves.slice(0, storyAt) : tried ? [...line, tried] : line), [phase, storyMoves, storyAt, line, tried])
  const { fens, tree } = useMemo(() => walk(mistake.fen, shownMoves), [mistake.fen, shownMoves])
  const lastPly = fens.length - 1
  const ply = viewPly ?? lastPly
  const node = mainline(tree)[ply]
  useMoveSounds(tree, node, settings.soundVolume, false)

  const finish = (wasShown: boolean, how: Found | null) => {
    setFound(how)
    onDone(!wasShown)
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
  const carryOn = async (p: LinePlan, moves: string[], how: Found, wasShown: boolean) => {
    const after = new Chess(mistake.fen)
    for (const m of moves) after.move(toMove(m))
    const yours = Math.ceil(moves.length / 2)
    const over = p.kind === 'single' || after.isGameOver() || (p.kind === 'tactic' && moves.length >= lineLength(p)) || (p.kind === 'line' && yours >= MAX_LINE)
    setLine(moves)
    if (over) return finish(wasShown, how)
    let next = p
    // A mate needs your next move in the line too (it's counted against); the others only the reply.
    if (p.kind === 'mate' ? moves.length + 1 >= p.moves.length : moves.length >= p.moves.length) {
      setPhase('checking')
      const r = await searchHere(after.fen())
      if (r === undefined) return
      const mate = r && mateFor(r.score, mistake.color)
      // The engine sees no mate from here after all, or has no reply: what you found stands.
      if (!r?.pv.length || (p.kind === 'mate' && !mate)) return finish(wasShown, how)
      next = { ...p, moves: [...moves, ...r.pv.slice(0, p.kind === 'mate' ? 2 * mate! : undefined)].slice(0, p.kind === 'mate' ? undefined : lineLength(p)) }
      setPlan(next)
    }
    // A line goes on past its first moves only while your next move would be the only good one.
    if (p.kind === 'line' && yours >= LINE_MOVES) {
      const reply = next.moves[moves.length]
      const there = new Chess(after.fen())
      there.move(toMove(reply))
      if (there.isGameOver()) return finish(wasShown, how)
      setPhase('reply')
      const r = await searchHere(there.fen(), 2)
      if (r === undefined) return
      if (!r?.pv.length || !(onlyMove(r.score, r.second, mistake.color) || forcing(there.fen(), r.pv[0]))) return finish(wasShown, how)
      next = { ...next, moves: [...moves, reply, ...r.pv] }
      setPlan(next)
    }
    setPhase('reply')
    setTimeout(() => {
      setLine([...moves, next.moves[moves.length]])
      setPhase('playing')
    }, 450)
  }

  const onMove = async (m: { from: string; to: string; promotion?: string }) => {
    if (phase !== 'playing' || !plan || viewPly !== null) return
    const uci = m.from + m.to + (m.promotion ?? '')
    const at = line.length
    const moves = [...line, uci]
    setWrongScore(null)
    if (uci === plan.moves[at]) {
      setFound('best')
      return void carryOn(plan, moves, 'best', shown)
    }
    const after = new Chess(mistake.fen)
    for (const x of moves) after.move(toMove(x))
    if (after.isCheckmate()) {
      setFound('good')
      return void carryOn(plan, moves, 'good', shown)
    }
    setTried(uci)
    setPhase('checking')
    let r: Awaited<ReturnType<LineSearch>> | undefined = after.isDraw() ? { score: { type: 'cp', value: 0 }, pv: [], depth: 0 } : null
    if (!r) r = await searchHere(after.fen())
    if (r === undefined) return
    // The bar for this move: the best you had where you stand. The first is the plan's (searched deeper); later on,
    // the position has moved on, so it's searched the same way as your move.
    let bar = plan.score
    if (at > 0 && plan.kind !== 'mate') {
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
      setWrongScore(evalText(r.score))
      setPhase('wrong')
    }
    if (plan.kind === 'mate') {
      const mate = mateFor(r.score, mistake.color)
      // Your moves left to the mate, this one included.
      const left = Math.ceil((plan.moves.length - at) / 2)
      if (!mate) return bad()
      if (mate > left - 1) {
        playSound('fail', settings.soundVolume)
        return setPhase('slower')
      }
      const next = { ...plan, moves: [...moves, ...r.pv.slice(0, 2 * mate)] }
      setPlan(next)
      setTried(null)
      setFound('good')
      return void carryOn(next, moves, 'good', shown)
    }
    if (!acceptable(bar, r.score, mistake.color)) return bad()
    setTried(null)
    setFound('good')
    if (plan.kind === 'single') return void carryOn(plan, moves, 'good', shown)
    if (plan.kind === 'line') {
      const next = { ...plan, moves: [...moves, ...r.pv] }
      setPlan(next)
      return void carryOn(next, moves, 'good', shown)
    }
    // Another way in: the tactic from here, if it still wins; if not, good moves in a row from here on.
    const { end } = tacticEnd(mistake.fen, mistake.color, [...moves, ...r.pv])
    const next: LinePlan = end < at + 2 ? { ...plan, kind: 'line', moves: [...moves, ...r.pv] } : { ...plan, moves: [...moves, ...r.pv].slice(0, end + 1) }
    setPlan(next)
    void carryOn(next, moves, 'good', shown)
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
    setFound(null)
    void carryOn(plan, [...line, move], 'best', true)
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

  const label = CLASS_INFO[mistake.cls].label
  const words = verdictWords(mistake.cls)
  const orientation: Color = flipped ? (mistake.color === 'white' ? 'black' : 'white') : mistake.color
  const side = `${sideName(mistake.color)} to move`
  const lastSan = line.length ? new Chess(fens[line.length - 1]).move(toMove(line[line.length - 1])).san : null
  const multi = plan && plan.kind !== 'single'
  // The engine's move here (the plan's first; the review's while the plan is being worked out).
  const best = plan?.moves[0] ?? mistake.best
  const bestSan = best === mistake.best ? mistake.bestSan : new Chess(mistake.fen).move(toMove(best)).san
  const yourMoves = Math.ceil(line.length / 2)
  const say: { tone: Tone; label: string; line: string; mood: RookMood } =
    phase === 'planning'
      ? { tone: 'plain', label: engine ? 'Looking at your move' : 'Starting the engine', line: `In the game you played ${mistake.playedSan} here.`, mood: 'thinking' }
      : phase === 'story'
        ? storyAt === 0
          ? { tone: 'turn', label: side, line: `In the game you played ${mistake.playedSan} here.`, mood: 'neutral' }
          : { tone: 'bad', label: `You played ${mistake.playedSan}`, line: `${mistake.playedSan} was ${words}. Can you see why?`, mood: 'ouch' }
      : phase === 'why'
        ? { tone: 'bad', label: `Why ${mistake.playedSan} was ${words}`, line: `Here's what it let them do.`, mood: 'thinking' }
      : phase === 'checking'
        ? { tone: 'plain', label: 'Checking', line: 'Stockfish is looking at your move.', mood: 'thinking' }
        : phase === 'wrong'
          ? { tone: 'bad', label: 'Not good enough', line: `That's ${wrongScore}. Try again.`, mood: 'ouch' }
          : phase === 'slower'
            ? { tone: 'bad', label: 'Slower mate', line: 'That mates too, but slower. Find the quickest.', mood: 'ouch' }
            : phase === 'solved'
              ? plan?.kind === 'mate'
                ? { tone: 'good', label: 'Solved', line: "Checkmate. That's the mate you missed.", mood: 'proud' }
                : plan?.kind === 'line'
                  ? { tone: 'good', label: 'Solved', line: COUNT_WORDS[yourMoves] ? `${COUNT_WORDS[yourMoves]} good moves in a row.` : 'That settles it.', mood: 'proud' }
                : plan?.kind === 'tactic'
                  ? { tone: 'good', label: 'Solved', line: `That wins ${plan.wins}.`, mood: 'proud' }
                  : found === 'best'
                    ? { tone: 'good', label: 'Best move', line: `${lastSan} is the engine's move too.`, mood: 'proud' }
                    : { tone: 'good', label: 'Good move', line: `${lastSan} works. The engine's pick: ${bestSan}.`, mood: 'pleased' }
              : phase === 'shown'
                ? multi
                  ? { tone: 'plain', label: 'That was the line', line: 'This one comes round again later.', mood: 'neutral' }
                  : { tone: 'plain', label: `The move was ${bestSan}`, line: 'This one comes round again later.', mood: 'neutral' }
                : yourMoves > 0 && found && !shown
                  ? {
                      tone: 'good',
                      label: found === 'best' ? 'Best move' : 'Good move',
                      line: found === 'best' ? 'Keep going.' : 'That works too. Keep going.',
                      mood: 'pleased',
                    }
                  : { tone: 'turn', label: side, line: plan ? lineGoal(plan, mistake.playedSan) : '', mood: 'neutral' }
  const wrong = phase !== 'story' && phase !== 'why' && phase !== 'checking' && Boolean(tried)
  // The move you played, as its verdict: before the story plays it, and while you look for a better one.
  const yourMistake: DrawShape = { orig: mistake.played.slice(0, 2) as Key, dest: mistake.played.slice(2, 4) as Key, brush: `verdict-${mistake.cls}` }
  const shapes: DrawShape[] =
    phase === 'shown' && !multi
      ? [{ orig: best.slice(0, 2) as Key, dest: best.slice(2, 4) as Key, brush: 'best' }]
      : (phase === 'story' && storyAt === 0) || (phase === 'playing' && line.length === 0 && viewPly === null)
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

  const findIt = (
    <button className="rp-morph next" onClick={() => setPhase('playing')} disabled={phase === 'planning' || (phase === 'story' && storyAt < 1)} aria-label="Find a better move">
      <span className="rp-morph-to" aria-hidden>
        Find a better move
      </span>
    </button>
  )
  const nextLabel = more ? 'Next mistake' : phase === 'solved' ? 'Done' : 'Try again'
  // Before you try: Why? at the left (a round Watch again once it's playing out) and Find a better move at the right
  // end. Then one pill, as Rated's Hint: Show the move at the left while you look, sliding to the right end into Next
  // mistake once it's over, with Open the game and Play it out springing in where it was. Skip waits at the right end.
  const go =
    phase === 'planning' || phase === 'story' || phase === 'why' ? (
      <div className="rp-go mk-go-wide">
        {phase === 'why' ? (
          <span className="rp-go-acts">
            <button className="icon-btn rp-round mk-again" onClick={() => setStoryAt(1)} disabled={storyAt < storyMoves.length} aria-label="Watch it again" title="Watch it again">
              <PuzzleIcon name="retry" />
            </button>
          </span>
        ) : (
          <button className="rp-morph mk-why" onClick={() => setPhase('why')} disabled={phase === 'planning' || storyAt < 1} title={`What ${mistake.playedSan} let them do`}>
            <span className="rp-morph-from">Why?</span>
          </button>
        )}
        {findIt}
      </div>
    ) : (
      <div className="rp-go">
        {done && (
          <span className="rp-go-acts">
            <button className="icon-btn rp-round rp-knight" onClick={onOpenGame} aria-label="Open the game" title="Open the game">
              <NavItemIcon item={KNIGHT} />
            </button>
            {canPlayOut(fens[ply]) && (
              <button className="icon-btn rp-round" onClick={() => playItOut(fens[ply], orientation)} aria-label="Play it out" title="Play this position on against the computer">
                <CassieFace />
              </button>
            )}
          </span>
        )}
        <button
          className={`rp-morph wide ${done ? 'next' : ''}`}
          onClick={done ? () => onNext(phase === 'solved') : () => void show()}
          disabled={!done && (phase !== 'playing' || viewPly !== null)}
          aria-label={done ? nextLabel : 'Show the move'}
          title={done ? undefined : 'Plays the next move for you. This one comes round again.'}
        >
          <span className="rp-morph-from" aria-hidden>
            <PuzzleIcon name="hint" />
            Show the move
          </span>
          <span className="rp-morph-to" aria-hidden>
            {nextLabel}
            {more && <NavIcon name="next" />}
          </span>
        </button>
        {!done && more && (
          <button className="btn ghost rp-skip" onClick={() => onNext(false)} disabled={phase === 'checking'}>
            Skip
          </button>
        )}
      </div>
    )

  // Where it's from and what it cost; under it how many are left and how many you fixed today (a phone has the first in its
  // page bar, and no room for the second).
  const card = (
    <section className="rp-score mk-card" aria-label="This mistake">
      <div className="rp-score-top">
        <ClassIcon cls={mistake.cls} size={30} title={label} />
        <strong className="puzzle-num">{mistake.playedSan}</strong>
        <span className="rp-delta down" title="Where the game stood, before and after it">
          {yourEval(mistake.bestScore, mistake.color)} → {yourEval(mistake.playedScore, mistake.color)}
        </span>
        <span className="mk-move">Move {Math.ceil(mistake.ply / 2)}</span>
      </div>
      <p className="mk-from">
        vs <b>{mistake.opponent}</b> · {formatDay(mistake.at / 1000)}
      </p>
      <XpStrip />
      {!phone && (
        <div className="mk-foot">
          {number}
          <span>
            <b>{fixedToday}</b> fixed today
          </span>
        </div>
      )}
    </section>
  )

  // The coach's note: why the move went wrong (what it did and let them do), or once it's over why the better move
  // works, one idea a step; then the line, to play on the board. A step from the explainer draws on the board while
  // pointed at, and plays its moves when clicked.
  const rows = explainer?.rows ?? []
  const said = done ? [betterText(explanation) ?? `${bestSan} was the move.`] : phase === 'why' ? storyParts(explanation?.coach, mistake) : []
  const whatHappens = explainer?.lines[0]
  const foot =
    phase === 'why'
      ? whatHappens
        ? { text: 'What happens:', line: whatHappens.text, play: () => setExplainPlay({ steps: playSteps({ fen: whatHappens.fen, uci: whatHappens.uci }), at: 0 }) }
        : storyMoves.length > 1
          ? { text: 'What happens:', line: lineSan(mistake.fen, storyMoves), play: () => setStoryAt(1) }
          : null
      : done
        ? multi
          ? { text: 'The line:', line: lineSan(mistake.fen, line), play: () => setExplainPlay({ steps: playSteps({ fen: mistake.fen, uci: line }), at: 0 }) }
          : {
              text: "The engine's move:",
              line: `${bestSan} (${evalText(plan?.score ?? mistake.bestScore)})`,
              play: () => setExplainPlay({ steps: playSteps({ fen: mistake.fen, uci: explanation?.lines.find((l) => l.from === 'before')?.uci ?? [best] }), at: 0 }),
            }
        : null
  const note = (phase === 'why' || done) && (
    <section key={done ? 'done' : 'why'} className="mk-note" aria-label="The coach's note">
      <h2>{done ? `Why ${bestSan} works` : `Why ${mistake.playedSan} was ${verdictWords}`}</h2>
      <ol>
        {said.map((text) => (
          <li key={text}>
            <span>{text}</span>
          </li>
        ))}
        {rows.map((r, i) => (
          <li key={`${r.key}-${i}`} className={pick === i ? 'on' : ''}>
            <button
              onMouseEnter={() => setPick(i)}
              onMouseLeave={() => setPick((p) => (p === i && !explainPlay ? null : p))}
              onClick={() => {
                setPick(i)
                setExplainPlay(r.play ? { steps: playSteps(r.play), at: 0 } : null)
              }}
            >
              {r.text}
            </button>
          </li>
        ))}
      </ol>
      {foot && (
        <div className="mk-line">
          <span>
            {foot.text} <b>{foot.line}</b>
          </span>
          <button onClick={foot.play}>Play</button>
        </div>
      )}
    </section>
  )

  const tone = say.tone === 'good' ? 'good' : say.tone === 'bad' ? 'bad' : ''
  return (
    <MistakePage
      board={
        <Board
          key={turn}
          fen={explainView?.fen ?? fens[ply]}
          orientation={orientation}
          lastMove={explainView ? explainView.lastMove : lastMoveOf(node)}
          shapes={explainPlay ? [] : pick !== null ? ((explainer?.rows[pick]?.shapes ?? []) as DrawShape[]) : shapes}
          theme={settings.boardTheme}
          coordinates={settings.coordinates}
          onMove={(m) => void onMove(m)}
          locked={phase !== 'playing' || viewPly !== null}
          wrong={ply === lastPly && !explainView && wrong}
          verdict={(phase === 'story' || phase === 'why') && storyAt === 1 && !explainView ? mistake.cls : undefined}
        />
      }
      turn={say.label}
      tone={tone}
      line={say.line}
      happy={phase === 'solved'}
      moodKey={`${turn}:${phase}:${line.length}:${storyAt > 0}`}
      go={go}
      card={card}
      note={note}
      pills={<VisitPills visit={visit} waiting={!done} />}
      top={phone && headerSlot && createPortal(number, headerSlot)}
      arrows={arrows}
    />
  )
}
