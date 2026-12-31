import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { HoldButton } from '../../components/HoldButton'
import { createPortal } from 'react-dom'
import { Board } from '../../components/Board'
import { NavIcon } from '../../components/NavIcons'
import { PillTabs } from '../../components/PillTabs'
import { PuzzleIcon } from '../../components/PuzzleIcons'
import { NavItemIcon } from '../../components/Sidebar'
import { closeWindow, turnWindow, WindowDialog } from '../../components/WindowDialog'
import { Gear } from '../../components/UserCard'
import { XpChip } from '../../components/Xp'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { levelUpReady } from '../../lib/myXp'
import { ANALYSE } from '../../lib/nav'
import { canPlayOut, playItOut } from '../../lib/practice'
import { nextRatedLine, nextThemeLine } from '../../lib/puzzleData'
import type { Color } from '../../lib/evaluation'
import { parsePuzzleLine, playerColor, sprintRating, SPRINT_MODES, SPRINT_START, SPRINT_STRIKES, themeName, type Puzzle, type SprintMode } from '../../lib/puzzles'
import { sprintRunTypes, THEME_GROUPS, THEME_KEYS, THEME_ORDER, type SprintEach } from '../../lib/puzzleThemes'
import { recordSprint } from '../../lib/puzzleStore'
import type { Settings } from '../../lib/settings'
import { playSound } from '../../lib/sound'
import { logUse } from '../../lib/usage'
import { analysePuzzle, CassieFace, EmptyBoard, FloatingArrows, FocusClose, GearFan, lastMoveOf, PuzzleLayout, sideName, usePuzzleFocus, usePuzzleSolve, useStepKeys, type SolveTiming, type ViewProps } from './shared'
import { PuzzleFacts, ResultRow, type Fact } from './Rated'
import { RunPuzzles, RunStats, secondsText, type RunEntry, type Shown } from './SprintResults'

const HEART = 'M12 20.8 10.6 19.5C5.4 14.9 2 11.8 2 8a4.9 4.9 0 0 1 5-5 5.5 5.5 0 0 1 5 2.3A5.5 5.5 0 0 1 17 3a4.9 4.9 0 0 1 5 5c0 3.8-3.4 6.9-8.6 11.5z'

interface Finished {
  mode: SprintMode
  /** The run's types: none is every kind. */
  themes: string[]
  history: RunEntry[]
  newBest: boolean
  best: number
  /** What Play again plays: the same types, or the next one. */
  next: string[]
  /** The first puzzle's rating. */
  from?: number
}

/** The settings window's pages: what's on the one that's open, and `go` to turn to the other. */
type Menu = (page: 'main' | 'types', go: (page: 'main' | 'types') => void) => ReactNode

/** Quick replies: in a sprint the clock is running. */
const QUICK: SolveTiming = { first: 250, reply: 150, wrong: 450 }
const MODES = Object.keys(SPRINT_MODES) as SprintMode[]
/** How far a Sprint puzzle may be from its step's rating (the steps are 60 apart). */
const NEAR = 40

const RECENT_KEY = 'rookahead.sprintRecent.v1'
/** How many of the last Sprint puzzles are kept out of the next runs. */
const RECENT_MAX = 400

function recentSprint(): string[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]')
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

function saveRecentSprint(ids: string[]) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(ids.slice(-RECENT_MAX)))
  } catch {
    // Storage blocked: only this run's puzzles are kept out.
  }
}

/** The run going on, saved as it goes: leaving the page (or opening Settings) and coming back carries on with it. */
const RUN_KEY = 'rookahead.sprintRun.v1'

interface SavedRun {
  mode: SprintMode
  history: RunEntry[]
  /** The puzzle on the board (it starts again from its first move), or null while the next one was on its way. */
  line: string | null
  /** When a timed run's clock runs out: it keeps running while you're away. */
  endsAt: number | null
  /** The kinds of puzzle in it (themes, "fork"); none is every kind. */
  themes?: string[]
  /** Before a run could have several: one kind, or null for every kind. */
  theme?: string | null
  /** The first puzzle's rating (older runs started at SPRINT_START). */
  from?: number
}

function loadRun(): SavedRun | null {
  try {
    const run = JSON.parse(localStorage.getItem(RUN_KEY) ?? 'null') as SavedRun | null
    if (!run || !(run.mode in SPRINT_MODES) || !Array.isArray(run.history)) return null
    return { ...run, themes: Array.isArray(run.themes) ? run.themes : run.theme ? [run.theme] : [] }
  } catch {
    return null
  }
}

function saveRun(run: SavedRun | null) {
  try {
    if (run) localStorage.setItem(RUN_KEY, JSON.stringify(run))
    else localStorage.removeItem(RUN_KEY)
  } catch {
    // Storage blocked: the run lasts as long as the page.
  }
}

/**
 * A run's results, kept as they change: a reload, or Back to them, finds them again (the history entry they were
 * shown in is marked), and so does coming back from one of their puzzles open in Analysis or played out (`left`).
 */
const RESULTS_KEY = 'rookahead.sprintResults.v1'

interface SavedResults {
  finished: Finished
  open: number | null
  shown: Shown
  left?: boolean
}

function loadResults(): SavedResults | null {
  try {
    const r = JSON.parse(sessionStorage.getItem(RESULTS_KEY) ?? 'null') as SavedResults | null
    return r?.finished && r.finished.mode in SPRINT_MODES && Array.isArray(r.finished.history) ? r : null
  } catch {
    return null
  }
}

/** The results' puzzle open in this history entry, if any: opening one is a step of its own, so Back closes it. */
function openInHistory(): number | null {
  const o = (history.state as { sprintOpen?: unknown } | null)?.sprintOpen
  return typeof o === 'number' ? o : null
}

/** True in the history entry results were shown in: reloading it, or coming Back to it, shows them again. */
function resultsInHistory(): boolean {
  return (history.state as { sprintResults?: unknown } | null)?.sprintResults === true
}

function saveResults(r: SavedResults | null) {
  try {
    if (r) sessionStorage.setItem(RESULTS_KEY, JSON.stringify(r))
    else sessionStorage.removeItem(RESULTS_KEY)
  } catch {
    // Storage blocked: coming back starts from the modes.
  }
}

/** The kinds of puzzle picked, kept for the next visit (v1 held one). */
const TYPE_KEY = 'rookahead.sprintType.v1'
const TYPES_KEY = 'rookahead.sprintTypes.v2'

function loadTypes(): string[] {
  try {
    const raw = localStorage.getItem(TYPES_KEY)
    if (raw === null) {
      const one = localStorage.getItem(TYPE_KEY)
      return one && THEME_KEYS.has(one) ? [one] : []
    }
    const list: unknown = JSON.parse(raw)
    return Array.isArray(list) ? list.filter((t): t is string => typeof t === 'string' && THEME_KEYS.has(t)) : []
  } catch {
    return []
  }
}

function saveTypes(types: string[]) {
  try {
    localStorage.setItem(TYPES_KEY, JSON.stringify(types))
    localStorage.removeItem(TYPE_KEY)
  } catch {
    // Storage blocked: every kind next time.
  }
}

/** What each run does with the types: kept for the next visit. */
const EACH_KEY = 'rookahead.sprintEach.v1'
const EACH: Record<SprintEach, string> = { mix: 'Mix the types', next: 'Next type', random: 'Random type' }

function loadEach(): SprintEach {
  try {
    const e = localStorage.getItem(EACH_KEY)
    return e && e in EACH ? (e as SprintEach) : 'mix'
  } catch {
    return 'mix'
  }
}

function saveEach(each: SprintEach) {
  try {
    localStorage.setItem(EACH_KEY, each)
  } catch {
    // Storage blocked: mixed next time.
  }
}

/** The first puzzle's rating, kept for the next visit. Bests are for runs from the easiest start. */
const START_KEY = 'rookahead.sprintStart.v1'
const STARTS = [SPRINT_START, 1000, 1400, 1800, 2200]

function loadStart(): number {
  try {
    const n = Number(localStorage.getItem(START_KEY))
    return STARTS.includes(n) ? n : SPRINT_START
  } catch {
    return SPRINT_START
  }
}

function saveStart(n: number) {
  try {
    localStorage.setItem(START_KEY, String(n))
  } catch {
    // Storage blocked: the easiest start next time.
  }
}

/** "Fork", "Fork, Pin", "Fork, Pin +1": the picked types in a few words. */
function typesLabel(types: string[], join = ', ') {
  if (types.length <= 2) return types.map(themeName).join(join)
  return `${types.slice(0, 2).map(themeName).join(join)} +${types.length - 2}`
}

function formatClock(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** Puzzle Sprint: as many puzzles as you can, getting harder, until the clock or three mistakes stop you. */
export function SprintView({ progress, update, settings, updateSettings, headerSlot, onOpenAnalysis }: ViewProps) {
  // A run left going carries on where it was; results come back after a reload or Back, or (once) from one of their
  // puzzles opened elsewhere.
  const [saved] = useState(loadRun)
  const [back] = useState(() => {
    const r = saved ? null : loadResults()
    return r && (r.left || resultsInHistory()) ? r : null
  })
  const [mode, setMode] = useState<SprintMode>(saved?.mode ?? back?.finished.mode ?? '3min')
  // The kinds of puzzle picked (none is every kind: forks only, forks and pins), and what each run does with them.
  const [types, setTypes] = useState(loadTypes)
  const [each, setEach] = useState(loadEach)
  const [from, setFrom] = useState(loadStart)
  const [running, setRunning] = useState<{ mode: SprintMode; themes: string[]; from: number; key: number; resume?: SavedRun } | null>(
    saved && { mode: saved.mode, themes: saved.themes ?? [], from: saved.from ?? SPRINT_START, key: 0, resume: saved },
  )
  // The one type the last run played, for the next one after it.
  const lastThemes = saved?.themes ?? back?.finished.themes
  const last = useRef<string | null>(lastThemes?.length === 1 ? lastThemes[0] : null)
  const [finished, setFinished] = useState<Finished | null>(back?.finished ?? null)
  // The results: the puzzle open on the big board (its place in the run), the one last looked at, all or only misses.
  // Coming back to the entry a puzzle was open in opens it again; to the results' own, it's only marked in the list.
  const [open, setOpen] = useState<number | null>(back && back.open !== null && openInHistory() === back.open ? back.open : null)
  const [lastOpen, setLastOpen] = useState<number | null>(back?.open ?? null)
  const [shown, setShown] = useState<Shown>(back?.shown ?? 'all')
  useEffect(() => {
    saveResults(finished && { finished, open, shown })
    if (finished && !resultsInHistory()) history.replaceState({ ...(history.state as object | null), sprintResults: true }, '')
  }, [finished, open, shown])
  const progressRef = useRef(progress)
  useEffect(() => {
    progressRef.current = progress
  }, [progress])
  // Back and Forward between the results and one of their puzzles (Back used to leave them, and lose them).
  const played = finished?.history.length ?? 0
  useEffect(() => {
    if (!played) return
    const onPop = () => {
      const o = openInHistory()
      const at = o !== null && o < played ? o : null
      setOpen(at)
      if (at !== null) setLastOpen(at)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [played])

  const start = (m: SprintMode, t: string[]) => {
    saveRun(null)
    setMode(m)
    setFinished(null)
    if (t.length === 1) last.current = t[0]
    setRunning({ mode: m, themes: t, from, key: Date.now() })
  }

  const end = useCallback(
    (m: SprintMode, t: string[], start: number, history: RunEntry[]) => {
      const score = history.filter((e) => e.solved).length
      // Bests are for runs of every kind from the easiest start.
      const { progress: next, newBest } = recordSprint(progressRef.current, m, score, undefined, !t.length && start === SPRINT_START)
      update(() => next)
      if (newBest) playSound('end', settings.soundVolume)
      setRunning(null)
      setOpen(null)
      setLastOpen(null)
      setShown('all')
      setFinished({ mode: m, themes: t, history, newBest, best: next.sprintBest[m] ?? 0, next: sprintRunTypes(types, each, last.current), from: start })
    },
    [update, settings.soundVolume, types, each],
  )

  if (running)
    return (
      <SprintRun
        key={running.key}
        mode={running.mode}
        themes={running.themes}
        from={running.from}
        resume={running.resume}
        best={running.themes.length || running.from !== SPRINT_START ? 0 : (progress.sprintBest[running.mode] ?? 0)}
        settings={settings}
        headerSlot={headerSlot}
        onOpenAnalysis={onOpenAnalysis}
        // A run's settings: the ones that don't change its puzzles (they're picked before it starts).
        menu={() => (
          <>
            <label className="pref-row">
              <span>Premoves</span>
              <span className="switch">
                <input type="checkbox" checked={settings.premoves} onChange={(e) => updateSettings({ premoves: e.target.checked })} />
                <span className="switch-track" />
              </span>
            </label>
          </>
        )}
        onEnd={(h) => end(running.mode, running.themes, running.from, h)}
      />
    )

  // Types and each run changed after a run: Play again plays the new choice.
  const pickTypes = (t: string[]) => {
    setTypes(t)
    saveTypes(t)
    if (finished) setFinished({ ...finished, next: sprintRunTypes(t, each, last.current) })
  }
  const pickEach = (e: SprintEach) => {
    setEach(e)
    saveEach(e)
    if (finished) setFinished({ ...finished, next: sprintRunTypes(types, e, last.current) })
  }
  const pickStart = (n: number) => {
    setFrom(n)
    saveStart(n)
  }
  // What the settings window holds: the kinds of puzzle (its second page), where a run starts, whether it mixes the kinds or
  // takes one at a time (only with several picked: there's nothing to choose otherwise).
  const menu: Menu = (page, go) =>
    page === 'types' ? (
      <TypeList types={types} onChange={pickTypes} />
    ) : (
      <>
        <button className="sp-types-row" onClick={() => go('types')}>
          <span>Puzzle types</span>
          <b>{types.length ? typesLabel(types) : 'All types'}</b>
          <NavIcon name="next" />
        </button>
        {types.length > 1 && <Picks label="Each run" value={each} options={Object.entries(EACH) as [SprintEach, string][]} onPick={pickEach} />}
        <Picks label="Start at" value={from} options={STARTS.map((n) => [n, num(n)] as const)} onPick={pickStart} />
      </>
    )
  const modes = <ModeRows mode={mode} best={progress.sprintBest} onPick={setMode} />

  if (finished) {
    const entry = open === null ? undefined : finished.history[open]
    const puzzle = entry?.line ? parsePuzzleLine(entry.line) : null
    // The first puzzle opened from the list is a step in the history; another from its pills takes its place.
    const openPuzzle = (i: number) => {
      const state = { ...(history.state as object | null), sprintOpen: i }
      if (open === null) history.pushState(state, '')
      else history.replaceState(state, '')
      setOpen(i)
      setLastOpen(i)
      window.scrollTo(0, 0)
    }
    const closePuzzle = () => {
      if (openInHistory() !== null) history.back()
      else setOpen(null)
    }
    if (entry && puzzle)
      return (
        <SprintReview
          key={open}
          entry={entry}
          puzzle={puzzle}
          settings={settings}
          headerSlot={headerSlot}
          menu={menu}
          score={<SprintScore score={finished.history.filter((e) => e.solved).length} />}
          back="Results"
          onPlayOut
          pills={<SprintPills history={finished.history} open={open} onOpen={openPuzzle} />}
          onBack={closePuzzle}
          onLeave={() => saveResults({ finished, open, shown, left: true })}
          onOpenAnalysis={onOpenAnalysis}
        />
      )
    const score = finished.history.filter((e) => e.solved).length
    // None to show: nothing played, or a run begun before its puzzles were kept.
    const puzzles = finished.history.some((e) => e.line) && (
      <RunPuzzles history={finished.history} shown={shown} onShown={setShown} from={lastOpen} settings={settings} onOpen={openPuzzle} />
    )
    const finishedFrom = finished.from ?? SPRINT_START
    // A run of every kind from the easiest start: the kind bests are for.
    const standard = !finished.themes.length && finishedFrom === SPRINT_START
    const say: { tone: string; label: string; line: string } = finished.newBest
      ? { tone: 'good', label: 'New best', line: `${score} solved, your best yet.` }
      : score
        ? { tone: '', label: 'Run over', line: standard ? `${score} solved. Your best is ${finished.best}.` : `${score} solved.` }
        : { tone: '', label: 'Run over', line: 'None solved this time. Go again?' }
    const again = finished.next.length === 1 && finished.next[0] !== finished.themes[0] ? `Next: ${themeName(finished.next[0])}` : 'Play again'
    return (
      <SprintPage
        headerSlot={headerSlot}
        board={<EmptyBoard settings={settings} />}
        puzzles={puzzles}
        turn={say.label}
        tone={say.tone}
        line={say.line}
        go={<SprintGo main={again} onMain={() => start(mode, finished.next)} />}
        score={<SprintScore score={score} newBest={finished.newBest} chips={<XpChip />} />}
        card={<RunStats history={finished.history} />}
        modes={modes}
        pills={!puzzles && <SprintPills history={finished.history} />}
        menu={menu}
      />
    )
  }

  return (
    <SprintPage
      headerSlot={headerSlot}
      board={<EmptyBoard settings={settings} />}
      turn="Puzzle Sprint"
      line={from === SPRINT_START ? 'Three mistakes end the run.' : `Starts at ${num(from)}. Three mistakes end the run.`}
      go={<SprintGo main="Start sprint" onMain={() => start(mode, sprintRunTypes(types, each, last.current))} />}
      modes={modes}
      menu={menu}
    />
  )
}

const num = (n: number) => n.toLocaleString('en-US')

/**
 * Sprint's page, as Rated's but without the coach: over the board one row, whose move it is (or how it went, or what's
 * on, with a `line` under it) and the `clock` at the right edge. Beside the board no panel: the settings button
 * (`menu`), the buttons' row level with the board's top, the run's card and the modes; `pills` at the column's foot.
 * Phones: the settings button in the page bar, the rest under the board, the buttons at the foot. `puzzles` (the
 * results) takes the big board's place; on phones it comes after the run's card.
 */
function SprintPage(props: { headerSlot?: HTMLElement | null; board: ReactNode; puzzles?: ReactNode; turn: string; tone?: string; line?: string; side?: Color; clock?: ReactNode; go: ReactNode; score?: ReactNode; card?: ReactNode; modes?: ReactNode; pills?: ReactNode; arrows?: ReactNode; playOut?: ReactNode; menu?: Menu }) {
  const { headerSlot, board, puzzles, turn, tone = '', line, side, clock, go: buttons, score, card, modes, pills, arrows, playOut, menu } = props
  const phone = useMediaQuery('(max-width: 1140px)')
  const focused = usePuzzleFocus(phone) && Boolean(menu)
  // The settings window, grown out of its button (where that was on the screen), and which of its pages is open.
  const [open, setOpen] = useState<DOMRect | null>(null)
  const [page, setPage] = useState<'main' | 'types'>('main')
  const go = (to: 'main' | 'types') => turnWindow(document.querySelector<HTMLDialogElement>('.sp-settings'), () => setPage(to))
  const gearButton = menu && (
    <button
      className={`icon-btn panel-gear rp-gear ${open ? 'active' : ''}`}
      onClick={(e) => {
        setPage('main')
        setOpen(e.currentTarget.getBoundingClientRect())
      }}
      aria-haspopup="dialog"
      aria-expanded={Boolean(open)}
      aria-label="Puzzle settings"
      title="Puzzle settings"
    >
      <Gear />
    </button>
  )
  const menuShown = menu && open && (
    <WindowDialog title={page === 'types' ? 'Puzzle types' : 'Puzzle settings'} className="sp-settings" from={open} onBack={page === 'types' ? () => go('main') : undefined} onClose={() => setOpen(null)}>
      {menu(page, go)}
    </WindowDialog>
  )
  const gear = menu && (
    <>
      {gearButton}
      {menuShown}
    </>
  )
  const say = (
    <p className={`rp-turn ${tone}`}>
      {side && !tone && <i className={side} aria-hidden />}
      {turn}
    </p>
  )
  return (
    <PuzzleLayout
      className={`puzzle-rated rated-page puzzle-sprint ${puzzles ? 'sprint-results' : ''}`}
      head={null}
      bare
      above={
        !focused && (
          <header className="sp-head">
            <div className="sp-say" role="status">
              {say}
              {line && <p className="sp-say-line">{line}</p>}
            </div>
            {clock}
          </header>
        )
      }
      board={puzzles ? !phone && puzzles : board}
    >
      {phone ? (
        <>
          {headerSlot && gear && createPortal(gear, headerSlot)}
          <div className="rp-under-board">
            {pills}
            {score}
            {card}
            {modes}
            {puzzles}
          </div>
          <div className="rp-bar-foot">{buttons}</div>
          {arrows && <FloatingArrows>{arrows}</FloatingArrows>}
        </>
      ) : (
        <>
          <div className="rp-top">
            {gearButton && <GearFan focused={focused}>{gearButton}</GearFan>}
            {menuShown}
          </div>
          {buttons}
          {score}
          {card}
          {modes}
          {/* In focus, whose move it is (or how it went) and the clock come under the card, then the pills. */}
          {focused && (
            <div className="rp-focus-row" role="status">
              <div className="sp-say">{say}</div>
              {clock}
            </div>
          )}
          {pills}
          {focused && <FocusClose />}
          {arrows && (
            <div className="rp-nav">
              {playOut}
              <span className="rp-nav-gap" />
              {arrows}
            </div>
          )}
        </>
      )}
    </PuzzleLayout>
  )
}

/** The move arrows at the board's foot, as on Rated; without a puzzle (one on its way), both wait. */
function StepArrows({ step, ply = 0, last = 0 }: { step?: (to: 'prev' | 'next') => void; ply?: number; last?: number }) {
  return (
    <span className="rp-steps">
      <HoldButton className="icon-btn rp-step" onStep={() => step?.('prev')} disabled={!step || ply === 0} aria-label="Previous move" title="Previous move (←)">
        <NavIcon name="prev" />
      </HoldButton>
      <HoldButton className="icon-btn rp-step" onStep={() => step?.('next')} disabled={!step || ply >= last} aria-label="Next move" title="Next move (→)">
        <NavIcon name="next" />
      </HoldButton>
    </span>
  )
}

/** Rated's top row: plain buttons at the left, whose move it is or the main button at the right end. */
function SprintGo({ children, main, onMain }: { children?: ReactNode; main?: string; onMain?: () => void }) {
  return (
    <div className="sp-go">
      {children}
      <span className="sp-go-gap" />
      {main && (
        <span className="sp-main">
          <i className="rp-glow" aria-hidden />
          <button onClick={onMain}>{main}</button>
        </span>
      )}
    </div>
  )
}

/** Rated's rating row with the run's own numbers: how many you've solved, and its hearts and clock at the end. */
function SprintScore({ score, newBest, chips }: { score: number; newBest?: boolean; chips?: ReactNode }) {
  return (
    <section className="rp-score rated sp-score" aria-label="Your run">
      <div className="rp-score-top">
        <span className="rp-label">Solved</span>
        <strong key={score} className="puzzle-num">
          {score}
        </strong>
        {newBest && <span className="rp-delta up">New best</span>}
        <span className="sp-chips">{chips}</span>
      </div>
    </section>
  )
}

/** A run's three hearts, the lost ones grey. */
function Hearts({ strikes }: { strikes: number }) {
  const hearts = SPRINT_STRIKES - strikes
  return (
    <span className="sp-chip hearts" role="img" aria-label={`${hearts} of ${SPRINT_STRIKES} hearts left`} title={hearts === 1 ? 'Last heart' : `${hearts} hearts left`}>
      {Array.from({ length: SPRINT_STRIKES }, (_, i) => (
        <svg key={i} className={i < hearts ? '' : 'gone'} viewBox="0 0 24 24" aria-hidden>
          <path d={HEART} />
        </svg>
      ))}
    </span>
  )
}

/** The time left, running down along its foot; red for the last twenty seconds. */
function RunClock({ left, limit }: { left: number; limit: number }) {
  return (
    <span className={`sp-chip clock ${left < 20_000 ? 'low' : ''}`} title="Time left">
      <PuzzleIcon name="clock" />
      <b>{formatClock(left)}</b>
      <span className="xp-chip-bar" aria-hidden>
        <i style={{ width: `${Math.max(0, Math.min(1, left / limit)) * 100}%` }} />
      </span>
    </span>
  )
}

/** The three modes side by side: the minutes big in italic (or the word), your best under them. */
function ModeRows({ mode, best, onPick }: { mode: SprintMode; best: Partial<Record<SprintMode, number>>; onPick: (m: SprintMode) => void }) {
  return (
    <div className="sp-md" role="radiogroup" aria-label="Sprint mode">
      {MODES.map((m) => {
        const ms = SPRINT_MODES[m].ms
        return (
          <button key={m} role="radio" aria-checked={mode === m} className={`sp-big ${mode === m ? 'on' : ''}`} onClick={() => onPick(m)} title={SPRINT_MODES[m].blurb}>
            <span className={`sp-mode-name ${ms ? '' : 'word'}`}>
              {ms ? (
                <>
                  <em>{ms / 60_000}</em>min
                </>
              ) : (
                <em>{SPRINT_MODES[m].label}</em>
              )}
            </span>
            <span>{best[m] ? `Best ${best[m]}` : 'No score'}</span>
          </button>
        )
      })}
    </div>
  )
}

/** A choice in the settings window, all of it on show: buttons as the modes are. */
function Picks<T extends string | number>({ label, value, options, onPick }: { label: string; value: T; options: (readonly [T, string])[]; onPick: (v: T) => void }) {
  return (
    <div className="sp-set">
      <h3>{label}</h3>
      <div className="play-picks" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }} role="radiogroup" aria-label={label}>
        {options.map(([v, name]) => (
          <button key={v} role="radio" aria-checked={v === value} className={`play-pick ${v === value ? 'on' : ''}`} onClick={() => onPick(v)}>
            {name}
          </button>
        ))}
      </div>
    </div>
  )
}

/** The settings window's second page: every type in its group, as many as you like; none is all of them. */
function TypeList({ types, onChange }: { types: string[]; onChange: (types: string[]) => void }) {
  // Kept in the list's order, whatever order they were picked in.
  const toggle = (key: string) => onChange(THEME_ORDER.filter((t) => (t === key ? !types.includes(t) : types.includes(t))))
  const pick = (key: string, label: string, on: boolean, click: () => void) => (
    <button key={key} className={`play-pick ${on ? 'on' : ''}`} role="checkbox" aria-checked={on} onClick={click}>
      {label}
    </button>
  )
  return (
    <div className="sp-types">
      <div>{pick('all', 'All types', !types.length, () => onChange([]))}</div>
      {THEME_GROUPS.map((g) => (
        <section key={g.name} aria-label={g.name}>
          <h3>{g.name}</h3>
          <div>{g.themes.map(([key]) => pick(key, themeName(key), types.includes(key), () => toggle(key)))}</div>
        </section>
      ))}
    </div>
  )
}

/** How many of a run's puzzles show beside the board (two rows), the one on it among them. A phone's strip has them all. */
const PILLS = 16

/**
 * The run's puzzles as Rated's last results: each one's rating, blue for a solve and red for a miss; the one on the board
 * waits as an empty pill (`playing`). Each opens its puzzle on the board (`onOpen`), where the `open` one is ringed. A long
 * run shows its newest, or from the open one, and the first pill says how many more there are: it opens them all. A phone's
 * strip scrolls through every one.
 */
function SprintPills({ history, playing = false, open = null, onOpen, onBack }: { history: RunEntry[]; playing?: boolean; open?: number | null; onOpen?: (index: number) => void; onBack?: () => void }) {
  const phone = useMediaQuery('(max-width: 1140px)')
  const [all, setAll] = useState(false)
  if (!history.length && !playing) return null
  const room = phone ? Infinity : PILLS - (playing ? 1 : 0)
  const long = history.length > room
  const fit = long ? room - 1 : room
  const newest = Math.max(0, history.length - fit)
  const first = Math.min(newest, open ?? newest)
  const pills = history.slice(first, first + fit).map((e, at) => {
    const i = first + at
    return {
      key: String(i),
      won: e.solved,
      what: e.rating,
      title: `${e.solved ? 'Solved' : 'Missed'}${onOpen && e.line ? ' · Open this puzzle' : ''}`,
      open: open === i,
      onClick: onOpen && e.line ? () => onOpen(i) : undefined,
    }
  })
  return (
    <>
      <ResultRow label="This run" playing={playing} onBack={onBack} back="Back to the run" pills={pills} more={long ? history.length - pills.length : 0} onMore={() => setAll(true)} />
      {all && createPortal(<WholeRun history={history} open={open} onOpen={onOpen} onClose={() => setAll(false)} />, document.body)}
    </>
  )
}

/** Every puzzle of a long run in a window, or only the missed ones, opened at the newest; picking one opens it on the board. */
function WholeRun({ history, open, onOpen, onClose }: { history: RunEntry[]; open: number | null; onOpen?: (index: number) => void; onClose: () => void }) {
  const [shown, setShown] = useState<Shown>('all')
  const list = useRef<HTMLOListElement>(null)
  useEffect(() => {
    const el = list.current
    if (!el) return
    const at = el.querySelector('.open')
    if (at) at.scrollIntoView({ block: 'center' })
    else el.scrollTop = el.scrollHeight
  }, [shown])
  const missed = history.filter((e) => !e.solved).length
  return (
    <WindowDialog title="This run" className="sp-run-dialog" onClose={onClose}>
      <PillTabs
        label="Puzzles shown"
        value={shown}
        options={[
          ['all', `All ${num(history.length)}`],
          ['missed', `Missed ${missed}`],
        ]}
        onChange={setShown}
      />
      <ol ref={list} className="rp-recent sp-all">
        {history.map(
          (e, i) =>
            (shown === 'all' || !e.solved) && (
              <li key={i} className={`${e.solved ? 'won' : 'lost'} ${open === i ? 'open' : ''}`}>
                <button
                  disabled={!onOpen || !e.line}
                  title={`Puzzle ${i + 1} · ${e.solved ? 'Solved' : 'Missed'}`}
                  onClick={(ev) => {
                    closeWindow(ev.currentTarget.closest('dialog'))
                    onOpen?.(i)
                  }}
                >
                  {e.rating}
                </button>
              </li>
            ),
        )}
      </ol>
    </WindowDialog>
  )
}

/**
 * One run: fetches puzzles up the rating ladder (the next one ahead of time) and keeps the clock. It's saved as it
 * goes, and `resume` carries on from a saved one.
 */
function SprintRun(props: { mode: SprintMode; themes: string[]; from: number; resume?: SavedRun; best: number; settings: Settings; menu: Menu; headerSlot?: HTMLElement | null; onOpenAnalysis: () => void; onEnd: (history: RunEntry[]) => void }) {
  const { mode, themes, from, resume, best, settings, menu, onEnd, headerSlot, onOpenAnalysis } = props
  // A past puzzle of the run on the board: the one you were on waits, and starts again from its first move. The clock runs on.
  const [peek, setPeek] = useState<number | null>(null)
  // Between a puzzle's last move and the next one, nothing opens: its result has yet to count.
  const settling = useRef(false)
  const limit = SPRINT_MODES[mode].ms
  const [history, setHistory] = useState<RunEntry[]>(resume?.history ?? [])
  const [line, setLine] = useState<string | null>(resume?.line ?? null)
  const puzzle = useMemo(() => (line ? parsePuzzleLine(line) : null), [line])
  const [endsAt, setEndsAt] = useState<number | null>(resume?.endsAt ?? null)
  const [now, setNow] = useState(Date.now)
  // Puzzles shown lately, this run and the ones before: none comes back for a while.
  const ids = useRef<string[]>([...recentSprint(), ...(resume?.history.map((e) => e.id) ?? []), ...(puzzle ? [puzzle.id] : [])])
  const upcoming = useRef<Promise<string> | null>(null)
  const historyRef = useRef(history)
  const ended = useRef(false)

  const finish = useCallback(
    (h: RunEntry[]) => {
      if (ended.current) return
      ended.current = true
      saveRun(null)
      saveRecentSprint(ids.current)
      // A level reached in the run shows now it's over.
      levelUpReady()
      onEnd(h)
    },
    [onEnd],
  )

  // Within NEAR of the step's rating, so the run climbs evenly.
  // With several types, each puzzle is one of them at random.
  const fetchFor = (n: number) => {
    const theme = themes.length ? themes[Math.floor(Math.random() * themes.length)] : null
    return theme ? nextThemeLine(theme, sprintRating(n, from), ids.current, Math.random, NEAR, NEAR) : nextRatedLine(sprintRating(n, from), ids.current, Math.random, NEAR, NEAR)
  }

  /** Shows puzzle number `n`, from the line fetched ahead if there is one. */
  const show = (n: number) => {
    const line = upcoming.current ?? fetchFor(n)
    upcoming.current = null
    line.then(
      (l) => {
        if (ended.current) return
        const p = parsePuzzleLine(l)
        if (!p) return finish(historyRef.current)
        ids.current.push(p.id)
        setLine(l)
        if (limit && n === 0) setEndsAt((e) => e ?? Date.now() + limit)
        upcoming.current = fetchFor(n + 1)
        upcoming.current.catch(() => {})
      },
      () => finish(historyRef.current),
    )
  }

  const started = useRef(false)
  useEffect(() => {
    if (started.current) return
    started.current = true
    const n = historyRef.current.length
    // Back to a saved run: its puzzle is on the board already, so only the one after it is fetched.
    if (puzzle) {
      upcoming.current = fetchFor(n + 1)
      upcoming.current.catch(() => {})
    } else show(n)
  })

  // Saved at every step, so leaving the page loses nothing.
  useEffect(() => {
    if (!ended.current) saveRun({ mode, history, line, endsAt, themes, from })
  }, [mode, history, line, endsAt, themes, from])

  // The clock: the run ends when it reaches zero.
  useEffect(() => {
    if (!endsAt) return
    const id = setInterval(() => {
      const t = Date.now()
      setNow(t)
      if (t >= endsAt) finish(historyRef.current)
    }, 200)
    return () => clearInterval(id)
  }, [endsAt, finish])

  const done = (solved: boolean, ms: number) => {
    settling.current = false
    if (!puzzle || !line || ended.current) return
    const h = [...historyRef.current, { id: puzzle.id, rating: puzzle.rating, solved, line, ms }]
    historyRef.current = h
    setHistory(h)
    if (h.filter((e) => !e.solved).length >= SPRINT_STRIKES) return finish(h)
    show(h.length)
  }

  const strikes = history.filter((e) => !e.solved).length
  const score = history.length - strikes
  const left = endsAt ? endsAt - now : limit
  // Which of the picked types a puzzle is (the first of them it has). With several picked, naming this one would give
  // it away: the card names the one you just finished instead.
  const mixed = themes.length > 1
  const lastLine = mixed ? history.at(-1)?.line : undefined
  const last = useMemo(() => (lastLine ? parsePuzzleLine(lastLine) : null), [lastLine])
  const shown = mixed ? last : puzzle
  const type = shown ? themes.find((t) => shown.themes.includes(t)) : undefined
  // Over the board, at its right edge.
  const clock = left !== null && limit ? <RunClock left={left} limit={limit} /> : undefined
  const top = <SprintScore score={score} chips={<Hearts strikes={strikes} />} />
  const facts: Fact[] = [
    type ? ['theme', last ? 'Last' : 'Type', themeName(type)] : ['theme', 'Puzzle', String(history.length + 1)],
    ['difficulty', 'Difficulty', puzzle ? num(puzzle.rating) : '–'],
    ['best', 'Best', best ? String(best) : '–'],
  ]
  const card = <PuzzleFacts facts={facts} />
  const openPast = (i: number) => !settling.current && setPeek(i)
  const back = () => setPeek(null)
  const pills = <SprintPills history={history} playing open={peek} onOpen={openPast} onBack={peek === null ? undefined : back} />
  const quit = (
    <SprintGo>
      <button className="rp-btn sp-quit" onClick={() => finish(historyRef.current)}>
        End run
      </button>
    </SprintGo>
  )

  const past = peek === null ? undefined : history[peek]
  const pastPuzzle = past?.line ? parsePuzzleLine(past.line) : null
  if (past && pastPuzzle)
    return <SprintReview key={peek} entry={past} puzzle={pastPuzzle} settings={settings} headerSlot={headerSlot} menu={menu} score={top} clock={clock} back="Resume" pills={pills} onBack={back} onLeave={() => {}} onOpenAnalysis={onOpenAnalysis} />

  if (!puzzle) {
    return (
      <SprintPage
        board={<EmptyBoard settings={settings} bare />}
        turn="Puzzle Sprint"
        line="Getting the first puzzle…"
        clock={clock}
        go={quit}
        score={top}
        headerSlot={headerSlot}
        card={card}
        pills={pills}
        arrows={<StepArrows />}
        menu={menu}
      />
    )
  }
  return <SprintPuzzle puzzle={puzzle} settings={settings} score={top} clock={clock} card={card} go={quit} pills={pills} menu={menu} headerSlot={headerSlot} onSettle={() => (settling.current = true)} onDone={done} />
}

interface SprintPuzzleProps {
  puzzle: Puzzle
  settings: Settings
  score: ReactNode
  clock?: ReactNode
  card: ReactNode
  go: ReactNode
  pills: ReactNode
  headerSlot?: HTMLElement | null
  /** The puzzle is over, its result about to count. */
  onSettle: () => void
  /** The settings button's menu: Premoves (the types can't change during a run). */
  menu: Menu
  /** Solved or not, and how long it took, ms. */
  onDone: (solved: boolean, ms: number) => void
}

function SprintPuzzle({ puzzle, settings, score, clock, card, go, pills, menu, headerSlot, onSettle, onDone }: SprintPuzzleProps) {
  const color = playerColor(puzzle)
  const s = usePuzzleSolve(puzzle, settings.soundVolume, QUICK)
  const [result, setResult] = useState<boolean | null>(null)
  // When the puzzle came up, and how long you took over it.
  const since = useRef(0)
  const took = useRef(0)
  useEffect(() => {
    since.current = Date.now()
  }, [puzzle.id])
  const [flipped, setFlipped] = useState(false)
  const [puzzleId, setPuzzleId] = useState(puzzle.id)
  if (puzzleId !== puzzle.id) {
    setPuzzleId(puzzle.id)
    setResult(null)
  }
  // No flip button, as on Rated: F flips. The arrows step through the moves while the clock runs on.
  const flip = useCallback(() => setFlipped((f) => !f), [])
  useStepKeys(s.step, flip)
  // The run re-renders with every clock tick; the timer below mustn't restart each time.
  const onDoneRef = useRef(onDone)
  useEffect(() => {
    onDoneRef.current = onDone
  })

  // A short beat to see the last move (or the wrong one), then the next puzzle.
  useEffect(() => {
    if (result === null) return
    const t = setTimeout(() => onDoneRef.current(result, took.current), result ? 300 : QUICK.wrong)
    return () => clearTimeout(t)
  }, [result])

  const onMove = (move: { from: string; to: string; promotion?: string }) => {
    if (result !== null) return
    const r = s.play(move.from + move.to + (move.promotion ?? ''))
    if (r === 'wrong' || r === 'solved') {
      took.current = Date.now() - since.current
      onSettle()
    }
    if (r === 'wrong') {
      playSound('fail', settings.soundVolume)
      setResult(false)
    } else if (r === 'solved') {
      playSound('success', settings.soundVolume)
      setResult(true)
      logUse('puzzle_solved', 'sprint')
    }
  }

  const say: { tone: string; label: string } =
    result === false
      ? { tone: 'bad', label: 'Not that one' }
      : result
        ? { tone: 'good', label: 'Solved' }
        : s.lastResult === 'correct'
          ? { tone: 'good', label: 'Best move' }
          : { tone: '', label: `${sideName(color)} to move` }

  return (
    <SprintPage
      board={
        <Board
          key={puzzle.id}
          fen={s.node.fen}
          orientation={flipped ? (color === 'white' ? 'black' : 'white') : color}
          lastMove={lastMoveOf(s.node)}
          shapes={[]}
          theme={settings.boardTheme}
          coordinates={settings.coordinates}
          onMove={onMove}
          // Premoves on: your next move can be queued while the reply comes, and plays as it lands.
          locked={result !== null || s.over || s.viewing || Boolean(s.wrong) || (!settings.premoves && !s.yourTurn)}
          premove={settings.premoves ? color : undefined}
          wrong={Boolean(s.wrong)}
        />
      }
      turn={say.label}
      tone={say.tone}
      headerSlot={headerSlot}
      side={color}
      clock={clock}
      go={go}
      score={score}
      card={card}
      pills={pills}
      arrows={<StepArrows step={s.step} ply={s.ply} last={s.lastPly} />}
      menu={menu}
    />
  )
}

/**
 * A puzzle of a finished run, open on the big board to try again: it counts for nothing, and a wrong move goes back.
 * Analyse opens it with its solution. `onLeave`: just before another page opens, to keep the results for coming back.
 */
function SprintReview(props: { entry: RunEntry; puzzle: Puzzle; settings: Settings; headerSlot?: HTMLElement | null; menu: Menu; score: ReactNode; clock?: ReactNode; back: string; onPlayOut?: boolean; pills: ReactNode; onBack: () => void; onLeave: () => void; onOpenAnalysis: () => void }) {
  const { entry, puzzle, settings, headerSlot, menu, score, clock, back, onPlayOut, pills, onBack, onLeave, onOpenAnalysis } = props
  const color = playerColor(puzzle)
  const s = usePuzzleSolve(puzzle, settings.soundVolume)
  const [flipped, setFlipped] = useState(false)
  const flip = useCallback(() => setFlipped((f) => !f), [])
  useStepKeys(s.step, flip)
  const orientation = flipped ? (color === 'white' ? 'black' : 'white') : color
  const onMove = (move: { from: string; to: string; promotion?: string }) => {
    const r = s.play(move.from + move.to + (move.promotion ?? ''))
    if (r === 'wrong') playSound('fail', settings.soundVolume)
    else if (r === 'solved') playSound('success', settings.soundVolume)
  }

  const say: { tone: string; label: string } = s.solve.solved
    ? { tone: 'good', label: 'Solved' }
    : s.wrong || s.lastResult === 'wrong'
      ? { tone: 'bad', label: 'Try again' }
      : s.lastResult === 'correct' && !s.viewing
        ? { tone: 'good', label: 'Best move' }
        : { tone: '', label: `${sideName(color)} to move` }

  // As on Rated, once it's over; not during a run, which it would leave.
  const phone = useMediaQuery('(max-width: 1140px)')
  const playOut = onPlayOut && s.over && canPlayOut(s.node.fen) && (
    <button
      className={phone ? 'rp-btn sp-cassie' : 'rp-cassie'}
      onClick={() => {
        onLeave()
        playItOut(s.node.fen, orientation)
      }}
      aria-label="Play against computer"
    >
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
  const acts = (
    <>
      <button
        className="rp-btn rp-analyse"
        title="Analyse, with the solution"
        onClick={() => {
          onLeave()
          analysePuzzle(puzzle, puzzle.moves, onOpenAnalysis)
        }}
      >
        <NavItemIcon item={ANALYSE} />
        <span>Analyse</span>
      </button>
      {phone && playOut}
    </>
  )

  return (
    <SprintPage
      headerSlot={headerSlot}
      board={
        <Board
          key={puzzle.id}
          fen={s.node.fen}
          orientation={orientation}
          lastMove={lastMoveOf(s.node)}
          shapes={[]}
          theme={settings.boardTheme}
          coordinates={settings.coordinates}
          onMove={onMove}
          locked={s.over || s.viewing || Boolean(s.wrong) || (!settings.premoves && !s.yourTurn)}
          premove={settings.premoves ? color : undefined}
          wrong={Boolean(s.wrong)}
        />
      }
      turn={say.label}
      tone={say.tone}
      side={color}
      clock={clock}
      playOut={!phone && playOut}
      go={
        <SprintGo main={back} onMain={onBack}>
          {acts}
        </SprintGo>
      }
      score={score}
      card={
        <PuzzleFacts facts={[['result', 'Result', entry.solved ? 'Solved' : 'Missed'], ['difficulty', 'Difficulty', num(puzzle.rating)], ...(entry.ms === undefined ? [] : [['clock', 'Time', secondsText(entry.ms)] as Fact])]} />
      }
      pills={pills}
      arrows={<StepArrows step={s.step} ply={s.ply} last={s.lastPly} />}
      menu={menu}
    />
  )
}
