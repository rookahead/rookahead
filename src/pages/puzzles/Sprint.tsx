import { Chess, type Square } from 'chess.js'
import type { DrawShape } from '@lichess-org/chessground/draw'
import type { Key } from '@lichess-org/chessground/types'
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { HoldButton } from '../../components/HoldButton'
import { createPortal } from 'react-dom'
import { Board } from '../../components/Board'
import { CoachFace } from '../../components/CoachFace'
import { NavIcon } from '../../components/NavIcons'
import { PuzzleIcon } from '../../components/PuzzleIcons'
import { ScrollArea } from '../../components/ScrollArea'
import { NavItemIcon } from '../../components/Sidebar'
import { TypedLine } from '../../components/TypedLine'
import { Gear } from '../../components/UserCard'
import { XpStrip } from '../../components/Xp'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { levelUpReady } from '../../lib/myXp'
import { ANALYSE } from '../../lib/nav'
import { canPlayOut, playItOut } from '../../lib/practice'
import { nextRatedLine, nextThemeLine } from '../../lib/puzzleData'
import { parsePuzzleLine, playerColor, puzzleGoal, solvedLine, sprintRating, SPRINT_MODES, SPRINT_START, SPRINT_STRIKES, themeName, type Puzzle, type SprintMode } from '../../lib/puzzles'
import { sprintRunTypes, THEME_GROUPS, THEME_KEYS, THEME_ORDER, type SprintEach } from '../../lib/puzzleThemes'
import { recordSprint } from '../../lib/puzzleStore'
import type { Settings } from '../../lib/settings'
import { playSound } from '../../lib/sound'
import { logUse } from '../../lib/usage'
import { analysePuzzle, CassieFace, CoachHintSwitch, EmptyBoard, FocusClose, GearFan, lastMoveOf, PuzzleLayout, SettingsMenu, sideName, usePresence, usePuzzleFocus, usePuzzleSolve, useStepKeys, type SolveTiming, type ViewProps } from './shared'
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
        coachHint={progress.prefs.coachHint}
        // A run's settings: the ones that don't change its puzzles (they're picked before it starts).
        menu={
          <>
            <CoachHintSwitch progress={progress} update={update} />
            <label className="pref-row">
              <span>Premoves</span>
              <span className="switch">
                <input type="checkbox" checked={settings.premoves} onChange={(e) => updateSettings({ premoves: e.target.checked })} />
                <span className="switch-track" />
              </span>
            </label>
          </>
        }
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
  // Puzzle types, Each run and Coach hint, in the settings button's menu.
  const menu = (
    <>
      {/* The kinds of puzzle (every kind when none is ticked), and whether a run mixes them or takes one at a time
          (only with several picked: there's nothing to choose otherwise). */}
      <TypesPicker types={types} onChange={pickTypes} />
      {types.length > 1 && <EachPicker each={each} onChange={pickEach} />}
      <StartPicker from={from} onChange={pickStart} />
      <CoachHintSwitch progress={progress} update={update} />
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
          coachHint={progress.prefs.coachHint}
          headerSlot={headerSlot}
          menu={menu}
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
        settings={settings}
        headerSlot={headerSlot}
        board={<EmptyBoard settings={settings} />}
        puzzles={puzzles}
        turn={say.label}
        tone={say.tone}
        line={say.line}
        happy={finished.newBest}
        moodKey={`sprint-end:${finished.history.length}`}
        go={<GoPill next label={again} onClick={() => start(mode, finished.next)} />}
        card={
          <section className="rp-score sp-card" aria-label="Your run">
            <div className="rp-score-top">
              <strong className="puzzle-num">{score}</strong>
              <span className="sp-unit">solved</span>
              {finished.newBest && <span className="rp-delta up sp-chip">New best</span>}
            </div>
            <div className="sp-meta">
              <span>
                {SPRINT_MODES[finished.mode].label} · {finished.themes.length ? typesLabel(finished.themes, ' + ') : 'All types'}
                {finishedFrom !== SPRINT_START && ` · From ${num(finishedFrom)}`}
              </span>
              {standard && finished.best > 0 && (
                <span>
                  Best <b>{finished.best}</b>
                </span>
              )}
            </div>
            <XpStrip />
            <RunStats history={finished.history} />
          </section>
        }
        modes={modes}
        pills={!puzzles && <SprintPills history={finished.history} />}
        menu={menu}
      />
    )
  }

  return (
    <SprintPage
      settings={settings}
      headerSlot={headerSlot}
      board={<EmptyBoard settings={settings} />}
      turn="Puzzle Sprint"
      line={from === SPRINT_START ? 'Puzzles start easy and get harder. Three mistakes end the run.' : `Puzzles start at ${num(from)} and get harder. Three mistakes end the run.`}
      moodKey="sprint"
      go={<GoPill next label="Start sprint" onClick={() => start(mode, sprintRunTypes(types, each, last.current))} />}
      modes={modes}
      menu={menu}
    />
  )
}

const num = (n: number) => n.toLocaleString('en-US')
const PIECE_NAMES: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }

/**
 * Sprint's page, as Rated's: the coach over the board (whose move it is, or what's on, over its line); beside the
 * board no panel: the settings button level with the coach (`menu`, between runs), the pill level with the board's
 * top, then the run's card and the modes, each a card of its own; `pills` under the board. Phones: the settings button
 * in the page bar, the cards and the pills under the board, the pill at the foot. `puzzles` (the results) takes the
 * big board's place; on phones it comes after the run's card.
 */
function SprintPage(props: { settings: Settings; headerSlot?: HTMLElement | null; board: ReactNode; puzzles?: ReactNode; turn: string; tone?: string; line: string; happy?: boolean; moodKey: string; go: ReactNode; card?: ReactNode; modes?: ReactNode; pills?: ReactNode; arrows?: ReactNode; menu?: ReactNode }) {
  const { headerSlot, board, puzzles, turn, tone = '', line, happy = false, moodKey, go, card, modes, pills, arrows, menu } = props
  const phone = useMediaQuery('(max-width: 1140px)')
  const focused = usePuzzleFocus(phone) && Boolean(menu)
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  const shown = usePresence(open, 140)
  const gearButton = menu && (
    <button className={`icon-btn panel-gear rp-gear ${open ? 'active' : ''}`} onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Puzzle settings" title="Puzzle settings">
      <Gear />
    </button>
  )
  const menuShown = menu && shown && (
    <SettingsMenu open={open} onClose={close}>
      {menu}
    </SettingsMenu>
  )
  const gear = menu && (
    <>
      {gearButton}
      {menuShown}
    </>
  )
  return (
    <PuzzleLayout
      className={`puzzle-rated puzzle-sprint ${puzzles ? 'sprint-results' : ''}`}
      head={null}
      bare
      above={
        !focused && (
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
        )
      }
      below={!phone && !focused && pills}
      board={puzzles ? !phone && puzzles : board}
    >
      {phone ? (
        <>
          {headerSlot && gear && createPortal(gear, headerSlot)}
          <div className="rp-under-board">
            {card}
            {puzzles}
            {card ? (
              modes
            ) : (
              modes && (
                <div className="sp-modes">
                  <ScrollArea label="Sprint modes">{modes}</ScrollArea>
                </div>
              )
            )}
            {pills}
          </div>
          <div className="rp-bar-foot">
            {go}
            {arrows}
          </div>
        </>
      ) : (
        <>
          <div className="rp-top">
            {gearButton && <GearFan focused={focused}>{gearButton}</GearFan>}
            {menuShown}
          </div>
          {go}
          {card}
          {modes}
          {/* In focus, whose move it is (or how it went) comes under the card, then the pills. */}
          {focused && (
            <div className="rp-focus-row" role="status">
              <p className={`rp-turn rp-focus-turn ${tone}`}>{turn}</p>
            </div>
          )}
          {focused && pills}
          {focused && <FocusClose />}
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

/**
 * Rated's pill: Start sprint, Play again and Results in the main blue at the row's right end (`next`), with round
 * buttons at its left (`acts`); End run plain at the left.
 */
function GoPill({ next = false, label, acts, onClick }: { next?: boolean; label: string; acts?: ReactNode; onClick: () => void }) {
  return (
    <div className="rp-go">
      {acts && <span className="rp-go-acts">{acts}</span>}
      {/* `fit`: as wide as its words ("Next: In-between move"), never narrower than the others. */}
      <button className={`rp-morph ${next ? 'next fit' : ''}`} onClick={onClick} aria-label={label}>
        <span className="rp-morph-from" aria-hidden>
          {next ? null : label}
        </span>
        <span className="rp-morph-to" aria-hidden>
          {next && <span className="rp-morph-label">{label}</span>}
          <NavIcon name="next" />
        </span>
      </button>
    </div>
  )
}

/**
 * The three modes, each a card of its own: the minutes big in italic with "min" beside them (Survival in words), and
 * your best at the right. The picked one is ringed in the light main blue.
 */
function ModeRows({ mode, best, onPick }: { mode: SprintMode; best: Partial<Record<SprintMode, number>>; onPick: (m: SprintMode) => void }) {
  return (
    <div className="sp-rows" role="radiogroup" aria-label="Sprint mode">
      {MODES.map((m) => {
        const ms = SPRINT_MODES[m].ms
        return (
          <button key={m} role="radio" aria-checked={mode === m} className={`sp-mode ${mode === m ? 'on' : ''}`} onClick={() => onPick(m)} title={SPRINT_MODES[m].blurb}>
            <span className={`sp-mode-name ${ms ? '' : 'word'}`}>
              {ms ? (
                <>
                  <em>{ms / 60_000}</em>min
                </>
              ) : (
                <em>{SPRINT_MODES[m].label}</em>
              )}
            </span>
            <span className={`sp-best ${best[m] ? '' : 'none'}`}>
              {best[m] ? (
                <>
                  Best<b>{best[m]}</b>
                </>
              ) : (
                'No score'
              )}
            </span>
          </button>
        )
      })}
    </div>
  )
}

/** A select-like button in the settings menu: its value and a chevron; it opens its own menu beside it. */
function PickButton({ label, value, open, onToggle }: { label: string; value: string; open: boolean; onToggle: (button: HTMLElement) => void }) {
  return (
    <button className="pref-select sprint-pick" aria-label={label} aria-haspopup="true" aria-expanded={open} onClick={(e) => onToggle(e.currentTarget)}>
      <span>{value}</span>
      <svg viewBox="0 0 24 24" aria-hidden>
        <path d="M6 9l6 6 6-6" />
      </svg>
    </button>
  )
}

/** Puzzle types: a button with the picked ones, opening a menu to tick any number of them. */
function TypesPicker({ types, onChange }: { types: string[]; onChange: (types: string[]) => void }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const close = useCallback(() => setAnchor(null), [])
  return (
    <div className="pref-row">
      <span>Puzzle types</span>
      <PickButton label="Puzzle types" value={types.length ? typesLabel(types) : 'All types'} open={Boolean(anchor)} onToggle={(b) => setAnchor(anchor ? null : b)} />
      {anchor && <TypesMenu anchor={anchor} types={types} onChange={onChange} onClose={close} />}
    </div>
  )
}

/** Each run: mix the types, or take the next or a random one; the same kind of menu as Puzzle types, one pick. */
function EachPicker({ each, onChange }: { each: SprintEach; onChange: (each: SprintEach) => void }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const close = useCallback(() => setAnchor(null), [])
  return (
    <div className="pref-row">
      <span>Each run</span>
      <PickButton label="Each run" value={EACH[each]} open={Boolean(anchor)} onToggle={(b) => setAnchor(anchor ? null : b)} />
      {anchor && (
        <PickMenu anchor={anchor} label="Each run" onClose={close}>
          {(Object.keys(EACH) as SprintEach[]).map((k) => (
            <button
              key={k}
              className={`sprint-menu-row ${each === k ? 'on' : ''}`}
              role="menuitemradio"
              aria-checked={each === k}
              onClick={() => {
                onChange(k)
                close()
              }}
            >
              <span className="sprint-tick round" aria-hidden />
              {EACH[k]}
            </button>
          ))}
        </PickMenu>
      )}
    </div>
  )
}

/** Start at: the first puzzle's rating, from the easiest up; the same kind of menu as Each run. */
function StartPicker({ from, onChange }: { from: number; onChange: (from: number) => void }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const close = useCallback(() => setAnchor(null), [])
  const label = (n: number) => (n === SPRINT_START ? `Easiest (${n})` : num(n))
  return (
    <div className="pref-row">
      <span>Start at</span>
      <PickButton label="Start at" value={label(from)} open={Boolean(anchor)} onToggle={(b) => setAnchor(anchor ? null : b)} />
      {anchor && (
        <PickMenu anchor={anchor} label="Start at" onClose={close}>
          {STARTS.map((n) => (
            <button
              key={n}
              className={`sprint-menu-row ${from === n ? 'on' : ''}`}
              role="menuitemradio"
              aria-checked={from === n}
              onClick={() => {
                onChange(n)
                close()
              }}
            >
              <span className="sprint-tick round" aria-hidden />
              {label(n)}
            </button>
          ))}
        </PickMenu>
      )}
    </div>
  )
}

/**
 * A menu drawn over the page beside its button, so the settings menu (which clips) can't cut it off: above it when
 * there's room, else under it. It closes on a click away, Escape, or the page scrolling or resizing.
 */
function PickMenu({ anchor, label, onClose, children }: { anchor: HTMLElement; label: string; onClose: () => void; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null)
  const r = anchor.getBoundingClientRect()
  const roomAbove = r.top - 16
  const roomBelow = window.innerHeight - r.bottom - 16
  const up = roomAbove >= Math.min(380, roomBelow)
  // On whole pixels, so the text isn't blurred.
  const style: CSSProperties = {
    right: Math.round(window.innerWidth - r.right),
    ...(up ? { bottom: Math.round(window.innerHeight - r.top + 6) } : { top: Math.round(r.bottom + 6) }),
    maxHeight: Math.round(Math.min(380, up ? roomAbove : roomBelow)),
  }

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (!root.current?.contains(target) && !anchor.contains(target)) onClose()
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    // The page scrolling would leave it behind: it closes (its own list scrolls as it likes).
    const onScroll = (e: Event) => !root.current?.contains(e.target as Node) && onClose()
    document.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', onClose)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', onClose)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [anchor, onClose])

  return createPortal(
    <div ref={root} className="sprint-menu" style={style} role="menu" aria-label={label}>
      {children}
    </div>,
    document.body,
  )
}

/** The types in their groups, each with a tick, and All types on top (none ticked). */
function TypesMenu({ anchor, types, onChange, onClose }: { anchor: HTMLElement; types: string[]; onChange: (types: string[]) => void; onClose: () => void }) {
  // Kept in the list's order, whatever order they were ticked in.
  const toggle = (key: string) => onChange(THEME_ORDER.filter((t) => (t === key ? !types.includes(t) : types.includes(t))))
  const row = (key: string, label: string, on: boolean, click: () => void) => (
    <button key={key} className={`sprint-menu-row ${on ? 'on' : ''}`} role="menuitemcheckbox" aria-checked={on} onClick={click}>
      <span className="sprint-tick" aria-hidden />
      {label}
    </button>
  )

  return (
    <PickMenu anchor={anchor} label="Puzzle types" onClose={onClose}>
      {row('all', 'All types', !types.length, () => onChange([]))}
      {THEME_GROUPS.map((g) => (
        <div key={g.name} role="group" aria-label={g.name}>
          <div className="sprint-menu-group">{g.name}</div>
          {g.themes.map(([key]) => row(key, themeName(key), types.includes(key), () => toggle(key)))}
        </div>
      ))}
    </PickMenu>
  )
}

/**
 * Each puzzle of the run under the board, as Rated's last twenty: its rating, in the main blue for a solve and red for a
 * miss; the one on the board waits as an empty pill (`playing`). During the run they only show how each went; from the
 * results each opens its puzzle on the board (`onOpen`), where the `open` one is ringed. Beside the panel there's room for two rows: a longer run's scroll, kept at the open pill or the newest.
 */
function SprintPills({ history, playing = false, open = null, onOpen }: { history: RunEntry[]; playing?: boolean; open?: number | null; onOpen?: (index: number) => void }) {
  const list = useRef<HTMLOListElement>(null)
  useEffect(() => {
    const el = list.current
    const pill = el?.children[open ?? el.children.length - 1] as HTMLElement | undefined
    if (!el || !pill) return
    el.scrollTop = pill.offsetTop - (el.clientHeight - pill.offsetHeight) / 2
    // On a phone it's one row, scrolled sideways.
    el.scrollLeft = pill.offsetLeft - el.offsetLeft - (el.clientWidth - pill.offsetWidth) / 2
  }, [history.length, open])
  if (!history.length && !playing) return null
  return (
    <ol ref={list} className="rp-recent sp-pills" aria-label="This run">
      {history.map((e, i) => (
        <li key={i} className={`${e.solved ? 'won' : 'lost'} ${open === i ? 'open' : ''}`}>
          {onOpen && e.line ? (
            <button onClick={() => onOpen(i)} aria-current={open === i || undefined} title={`${e.solved ? 'Solved' : 'Missed'} · Open this puzzle`}>
              {e.rating}
            </button>
          ) : (
            <span title={e.solved ? 'Solved' : 'Missed'}>{e.rating}</span>
          )}
        </li>
      ))}
      {playing && <li className="now" aria-label="This puzzle" />}
    </ol>
  )
}

/**
 * The run's card: puzzles solved and the clock, the hearts left (a miss costs one), the time as a bar, and the
 * puzzle's number and rating with your best, or in a run of picked types this puzzle's type (`last`: the one before
 * it, in a run of several types). Survival has no clock and no bar.
 */
function RunCard({ score, strikes, left, limit, number, rating, best, type, last }: { score: number; strikes: number; left: number | null; limit: number | null; number: number; rating?: number; best: number; type?: string; last?: boolean }) {
  const low = left !== null && left < 20_000
  const hearts = SPRINT_STRIKES - strikes
  return (
    <section className="rp-score sp-card" aria-label="This run">
      <div className="rp-score-top">
        <strong key={score} className="puzzle-num">
          {score}
        </strong>
        <span className="sp-unit">solved</span>
        {left !== null && (
          <span className={`sp-clock ${low ? 'low' : ''}`} title="Time left">
            <PuzzleIcon name="clock" />
            {formatClock(left)}
          </span>
        )}
      </div>
      <div className="dp-hearts" role="img" aria-label={`${hearts} of ${SPRINT_STRIKES} hearts left`}>
        {Array.from({ length: SPRINT_STRIKES }, (_, i) => (
          <svg key={i} className={i < hearts ? '' : 'gone'} viewBox="0 0 24 24" aria-hidden>
            <path d={HEART} />
          </svg>
        ))}
        <span>{hearts === 1 ? 'Last heart' : `${hearts} hearts left`}</span>
      </div>
      {left !== null && limit && (
        <div className={`sp-time ${low ? 'low' : ''}`} role="progressbar" aria-label="Time left" aria-valuemin={0} aria-valuemax={limit / 1000} aria-valuenow={Math.ceil(left / 1000)}>
          <span style={{ width: `${Math.max(0, Math.min(1, left / limit)) * 100}%` }} />
        </div>
      )}
      <div className="sp-meta">
        <span>{rating ? <>Puzzle {number} · rated <b>{num(rating)}</b></> : `Puzzle ${number}`}</span>
        {type ? (
          <span>
            {last && 'Last: '}
            <b>{themeName(type)}</b>
          </span>
        ) : best > 0 ? (
          <span>
            Best <b>{best}</b>
          </span>
        ) : null}
      </div>
    </section>
  )
}

/**
 * One run: fetches puzzles up the rating ladder (the next one ahead of time) and keeps the clock. It's saved as it
 * goes, and `resume` carries on from a saved one.
 */
function SprintRun(props: { mode: SprintMode; themes: string[]; from: number; resume?: SavedRun; best: number; settings: Settings; coachHint: boolean; menu: ReactNode; onEnd: (history: RunEntry[]) => void }) {
  const { mode, themes, from, resume, best, settings, coachHint, menu, onEnd } = props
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
  const card = <RunCard score={score} strikes={strikes} left={left} limit={limit} number={history.length + 1} rating={puzzle?.rating} best={best} type={type} last={mixed} />
  const pills = <SprintPills history={history} playing />
  const quit = <GoPill label="End run" onClick={() => finish(historyRef.current)} />

  if (!puzzle) {
    return (
      <SprintPage
        settings={settings}
        board={<EmptyBoard settings={settings} bare />}
        turn="Puzzle Sprint"
        line="Getting the first puzzle…"
        moodKey="sprint-load"
        go={quit}
        card={card}
        pills={pills}
        arrows={<StepArrows />}
        menu={menu}
      />
    )
  }
  return <SprintPuzzle puzzle={puzzle} settings={settings} coachHint={coachHint} card={card} go={quit} pills={pills} menu={menu} onDone={done} />
}

interface SprintPuzzleProps {
  puzzle: Puzzle
  settings: Settings
  coachHint: boolean
  card: ReactNode
  go: ReactNode
  pills: ReactNode
  /** The settings button's menu: Coach hint and Premoves (the types can't change during a run). */
  menu: ReactNode
  /** Solved or not, and how long it took, ms. */
  onDone: (solved: boolean, ms: number) => void
}

function SprintPuzzle({ puzzle, settings, coachHint, card, go, pills, menu, onDone }: SprintPuzzleProps) {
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
    if (r === 'wrong' || r === 'solved') took.current = Date.now() - since.current
    if (r === 'wrong') {
      playSound('fail', settings.soundVolume)
      setResult(false)
    } else if (r === 'solved') {
      playSound('success', settings.soundVolume)
      setResult(true)
      logUse('puzzle_solved', 'sprint')
    }
  }

  const say: { tone: string; label: string; line: string } =
    result === false
      ? { tone: 'bad', label: 'Not that one', line: 'That costs a heart.' }
      : result
        ? { tone: 'good', label: 'Solved', line: 'Next one.' }
        : s.lastResult === 'correct'
          ? { tone: 'good', label: 'Best move', line: 'Keep going.' }
          : { tone: '', label: `${sideName(color)} to move`, line: puzzleGoal(puzzle, coachHint) }

  return (
    <SprintPage
      settings={settings}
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
      line={say.line}
      happy={result === true}
      moodKey={puzzle.id}
      go={go}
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
function SprintReview(props: { entry: RunEntry; puzzle: Puzzle; settings: Settings; coachHint: boolean; headerSlot?: HTMLElement | null; menu: ReactNode; pills: ReactNode; onBack: () => void; onLeave: () => void; onOpenAnalysis: () => void }) {
  const { entry, puzzle, settings, coachHint, headerSlot, menu, pills, onBack, onLeave, onOpenAnalysis } = props
  const color = playerColor(puzzle)
  const s = usePuzzleSolve(puzzle, settings.soundVolume)
  const [flipped, setFlipped] = useState(false)
  const flip = useCallback(() => setFlipped((f) => !f), [])
  useStepKeys(s.step, flip)
  const orientation = flipped ? (color === 'white' ? 'black' : 'white') : color
  // Hint, twice, as on Rated: first the piece to move, then the move itself. Nothing counts here.
  const [hint, setHint] = useState<number | null>(null)
  const hintSquare = hint !== null && hint === s.solve.played.length && s.yourTurn ? puzzle.moves[hint].slice(0, 2) : null
  const hintPiece = hintSquare ? new Chess(s.node.fen).get(hintSquare as Square)?.type : undefined
  const onHint = () => {
    if (!hintSquare) return setHint(s.solve.played.length)
    setHint(null)
    s.show()
  }
  const shapes: DrawShape[] = hintSquare ? [{ orig: hintSquare as Key, brush: 'suggest' }] : []

  const onMove = (move: { from: string; to: string; promotion?: string }) => {
    const r = s.play(move.from + move.to + (move.promotion ?? ''))
    if (r === 'wrong') playSound('fail', settings.soundVolume)
    else if (r === 'solved') playSound('success', settings.soundVolume)
  }

  const say: { tone: string; label: string; line: string } = s.solve.solved
    ? { tone: 'good', label: 'Solved', line: solvedLine(puzzle) }
    : s.wrong || s.lastResult === 'wrong'
      ? { tone: 'bad', label: 'Not that one', line: 'Try again.' }
      : hintSquare
        ? { tone: '', label: `${sideName(color)} to move`, line: `This ${PIECE_NAMES[hintPiece ?? 'p']} has the move.` }
        : s.lastResult === 'correct' && !s.viewing
          ? { tone: 'good', label: 'Best move', line: 'Keep going.' }
          : { tone: '', label: `${sideName(color)} to move`, line: puzzleGoal(puzzle, coachHint) }

  const acts = (
    <>
      {!s.over && (
        <button
          className="icon-btn rp-round"
          onClick={onHint}
          disabled={!s.yourTurn}
          aria-label="Hint"
          title={hintSquare ? 'Play this one move for you' : 'Show the piece to move'}
        >
          <PuzzleIcon name="hint" />
        </button>
      )}
      <button
        className="icon-btn rp-round rp-analyse"
        onClick={() => {
          onLeave()
          analysePuzzle(puzzle, puzzle.moves, onOpenAnalysis)
        }}
        aria-label="Analyse"
        title="Analyse, with the solution"
      >
        <NavItemIcon item={ANALYSE} />
      </button>
      {canPlayOut(s.node.fen) && (
        <button
          className="icon-btn rp-round"
          onClick={() => {
            onLeave()
            playItOut(s.node.fen, orientation)
          }}
          aria-label="Play it out"
          title="Play this position on against the computer"
        >
          <CassieFace />
        </button>
      )}
    </>
  )

  return (
    <SprintPage
      settings={settings}
      headerSlot={headerSlot}
      board={
        <Board
          key={puzzle.id}
          fen={s.node.fen}
          orientation={orientation}
          lastMove={lastMoveOf(s.node)}
          shapes={shapes}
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
      line={say.line}
      happy={s.solve.solved}
      moodKey={`sprint-review:${puzzle.id}`}
      go={<GoPill next label="Results" acts={acts} onClick={onBack} />}
      card={
        <section className="rp-score sp-card" aria-label="This puzzle">
          <div className="rp-score-top">
            <strong className="puzzle-num">{num(puzzle.rating)}</strong>
            <span className="sp-unit">puzzle rating</span>
          </div>
          <div className="sp-meta">
            <span>
              {entry.solved ? 'Solved' : 'Missed'} in the run
              {entry.ms !== undefined && (
                <>
                  {' · '}
                  <b>{secondsText(entry.ms)}</b>
                </>
              )}
            </span>
          </div>
        </section>
      }
      pills={pills}
      arrows={<StepArrows step={s.step} ply={s.ply} last={s.lastPly} />}
      menu={menu}
    />
  )
}
