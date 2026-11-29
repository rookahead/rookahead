import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Board } from '../../components/Board'
import { CoachFace } from '../../components/CoachFace'
import { NavIcon } from '../../components/NavIcons'
import { PuzzleIcon } from '../../components/PuzzleIcons'
import { TypedLine } from '../../components/TypedLine'
import { Gear } from '../../components/UserCard'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { nextRatedLine, nextThemeLine } from '../../lib/puzzleData'
import { parsePuzzleLine, playerColor, puzzleGoal, sprintRating, SPRINT_MODES, SPRINT_STRIKES, themeName, type Puzzle, type SprintMode } from '../../lib/puzzles'
import { sprintRunTypes, THEME_GROUPS, THEME_KEYS, THEME_ORDER, type SprintEach } from '../../lib/puzzleThemes'
import { recordSprint } from '../../lib/puzzleStore'
import type { Settings } from '../../lib/settings'
import { playSound } from '../../lib/sound'
import { logUse } from '../../lib/usage'
import { HEART } from './Daily'
import { EmptyBoard, CoachHintSwitch, lastMoveOf, PuzzleLayout, SettingsMenu, sideName, usePresence, usePuzzleSolve, useStepKeys, type SolveTiming, type ViewProps } from './shared'

interface RunEntry {
  id: string
  rating: number
  solved: boolean
}

interface Finished {
  mode: SprintMode
  /** The run's types: none is every kind. */
  themes: string[]
  history: RunEntry[]
  newBest: boolean
  best: number
  /** What Play again plays: the same types, or the next one. */
  next: string[]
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

/** "Fork", "Fork, Pin", "Fork, Pin +1": the picked types in a few words. */
function typesLabel(types: string[], join = ', ') {
  if (types.length <= 2) return types.map(themeName).join(join)
  return `${types.slice(0, 2).map(themeName).join(join)} +${types.length - 2}`
}

function formatClock(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

const noStep = () => {}

/** Puzzle Sprint: as many puzzles as you can, getting harder, until the clock or three mistakes stop you. */
export function SprintView({ progress, update, settings, headerSlot }: ViewProps) {
  // A run left going carries on where it was.
  const [saved] = useState(loadRun)
  const [mode, setMode] = useState<SprintMode>(saved?.mode ?? '3min')
  // The kinds of puzzle picked (none is every kind: forks only, forks and pins), and what each run does with them.
  const [types, setTypes] = useState(loadTypes)
  const [each, setEach] = useState(loadEach)
  const [running, setRunning] = useState<{ mode: SprintMode; themes: string[]; key: number; resume?: SavedRun } | null>(
    saved && { mode: saved.mode, themes: saved.themes ?? [], key: 0, resume: saved },
  )
  // The one type the last run played, for the next one after it.
  const last = useRef<string | null>(saved?.themes?.length === 1 ? saved.themes[0] : null)
  const [finished, setFinished] = useState<Finished | null>(null)
  const progressRef = useRef(progress)
  useEffect(() => {
    progressRef.current = progress
  }, [progress])

  const start = (m: SprintMode, t: string[]) => {
    saveRun(null)
    setMode(m)
    setFinished(null)
    if (t.length === 1) last.current = t[0]
    setRunning({ mode: m, themes: t, key: Date.now() })
  }

  const end = useCallback(
    (m: SprintMode, t: string[], history: RunEntry[]) => {
      const score = history.filter((e) => e.solved).length
      // Bests are for runs of every kind.
      const { progress: next, newBest } = recordSprint(progressRef.current, m, score, undefined, !t.length)
      update(() => next)
      if (newBest) playSound('end', settings.soundVolume)
      setRunning(null)
      setFinished({ mode: m, themes: t, history, newBest, best: next.sprintBest[m] ?? 0, next: sprintRunTypes(types, each, last.current) })
    },
    [update, settings.soundVolume, types, each],
  )

  if (running)
    return (
      <SprintRun
        key={running.key}
        mode={running.mode}
        themes={running.themes}
        resume={running.resume}
        best={running.themes.length ? 0 : (progress.sprintBest[running.mode] ?? 0)}
        settings={settings}
        coachHint={progress.prefs.coachHint}
        onEnd={(h) => end(running.mode, running.themes, h)}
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
  // Puzzle types, Each run and Coach hint, in the settings button's menu.
  const menu = (
    <>
      {/* The kinds of puzzle (every kind when none is ticked), and whether a run mixes them or takes one at a time. */}
      <TypesPicker types={types} onChange={pickTypes} />
      <EachPicker each={each} onChange={pickEach} />
      <CoachHintSwitch progress={progress} update={update} />
    </>
  )
  const modes = <ModeRows mode={mode} best={progress.sprintBest} onPick={setMode} />

  if (finished) {
    const score = finished.history.filter((e) => e.solved).length
    const top = Math.max(0, ...finished.history.filter((e) => e.solved).map((e) => e.rating))
    const say: { tone: string; label: string; line: string } = finished.newBest
      ? { tone: 'good', label: 'New best', line: `${score} solved, your best yet.` }
      : score
        ? { tone: '', label: 'Run over', line: finished.themes.length ? `${score} solved.` : `${score} solved. Your best is ${finished.best}.` }
        : { tone: '', label: 'Run over', line: 'None solved this time. Go again?' }
    const again = finished.next.length === 1 && finished.next[0] !== finished.themes[0] ? `Next: ${themeName(finished.next[0])}` : 'Play again'
    return (
      <SprintPage
        settings={settings}
        headerSlot={headerSlot}
        board={<EmptyBoard settings={settings} />}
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
              </span>
              {top > 0 && (
                <span>
                  Hardest solved <b>{num(top)}</b>
                </span>
              )}
            </div>
          </section>
        }
        modes={modes}
        pills={<SprintPills history={finished.history} />}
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
      line="Puzzles start easy and get harder. Three mistakes end the run."
      moodKey="sprint"
      go={<GoPill next label="Start sprint" onClick={() => start(mode, sprintRunTypes(types, each, last.current))} />}
      modes={modes}
      menu={menu}
    />
  )
}

const num = (n: number) => n.toLocaleString('en-US')

/**
 * Sprint's page, as Rated's: the coach over the board (whose move it is, or what's on, over its line); beside the
 * board no panel: the settings button level with the coach (`menu`, between runs), the pill level with the board's
 * top, then the run's card and the modes, each a card of its own; `pills` under the board. Phones: the settings button
 * in the page bar, the cards and the pills under the board, the pill at the foot.
 */
function SprintPage(props: { settings: Settings; headerSlot?: HTMLElement | null; board: ReactNode; turn: string; tone?: string; line: string; happy?: boolean; moodKey: string; go: ReactNode; card?: ReactNode; modes?: ReactNode; pills?: ReactNode; menu?: ReactNode }) {
  const { headerSlot, board, turn, tone = '', line, happy = false, moodKey, go, card, modes, pills, menu } = props
  const phone = useMediaQuery('(max-width: 1000px)')
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  const shown = usePresence(open, 140)
  const gear = menu && (
    <>
      <button className={`icon-btn panel-gear rp-gear ${open ? 'active' : ''}`} onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Puzzle settings" title="Puzzle settings">
        <Gear />
      </button>
      {shown && (
        <SettingsMenu open={open} onClose={close}>
          {menu}
        </SettingsMenu>
      )}
    </>
  )
  return (
    <PuzzleLayout
      className="puzzle-rated puzzle-sprint"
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
          {headerSlot && gear && createPortal(gear, headerSlot)}
          <div className="rp-under-board">
            {card}
            {modes}
            {pills}
          </div>
          <div className="rp-bar-foot">{go}</div>
        </>
      ) : (
        <>
          <div className="rp-top">{gear}</div>
          {go}
          {card}
          {modes}
        </>
      )}
    </PuzzleLayout>
  )
}

/** Rated's pill: Start sprint and Play again in the main blue at the row's right end (`next`); End run plain at its left. */
function GoPill({ next = false, label, onClick }: { next?: boolean; label: string; onClick: () => void }) {
  return (
    <div className="rp-go">
      <button className={`rp-morph ${next ? 'next' : ''}`} onClick={onClick} aria-label={label}>
        <span className="rp-morph-from" aria-hidden>
          {next ? null : label}
        </span>
        <span className="rp-morph-to" aria-hidden>
          {next && label}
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
 * miss; the one on the board waits as an empty pill (`playing`). Each opens its puzzle on Lichess in a new tab, during
 * the run too (the clock keeps running).
 */
function SprintPills({ history, playing = false }: { history: RunEntry[]; playing?: boolean }) {
  if (!history.length && !playing) return null
  return (
    <ol className="rp-recent sp-pills" aria-label="This run">
      {history.map((e, i) => (
        <li key={i} className={e.solved ? 'won' : 'lost'}>
          <a href={`https://lichess.org/training/${e.id}`} target="_blank" rel="noreferrer" title={`${e.solved ? 'Solved' : 'Missed'} · Puzzle ${e.id} on Lichess`}>
            {e.rating}
          </a>
        </li>
      ))}
      {playing && <li className="now" aria-label="This puzzle" />}
    </ol>
  )
}

/**
 * The run's card: puzzles solved and the clock, the hearts left (a miss costs one), the time as a bar, and the
 * puzzle's number and rating with your best. Survival has no clock and no bar.
 */
function RunCard({ score, strikes, left, limit, number, rating, best }: { score: number; strikes: number; left: number | null; limit: number | null; number: number; rating?: number; best: number }) {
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
        {best > 0 && (
          <span>
            Best <b>{best}</b>
          </span>
        )}
      </div>
    </section>
  )
}

/**
 * One run: fetches puzzles up the rating ladder (the next one ahead of time) and keeps the clock. It's saved as it
 * goes, and `resume` carries on from a saved one.
 */
function SprintRun(props: { mode: SprintMode; themes: string[]; resume?: SavedRun; best: number; settings: Settings; coachHint: boolean; onEnd: (history: RunEntry[]) => void }) {
  const { mode, themes, resume, best, settings, coachHint, onEnd } = props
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
      onEnd(h)
    },
    [onEnd],
  )

  // Within NEAR of the step's rating, so the run climbs evenly.
  // With several types, each puzzle is one of them at random.
  const fetchFor = (n: number) => {
    const theme = themes.length ? themes[Math.floor(Math.random() * themes.length)] : null
    return theme ? nextThemeLine(theme, sprintRating(n), ids.current, Math.random, NEAR, NEAR) : nextRatedLine(sprintRating(n), ids.current, Math.random, NEAR, NEAR)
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
    if (!ended.current) saveRun({ mode, history, line, endsAt, themes })
  }, [mode, history, line, endsAt, themes])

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

  const done = (solved: boolean) => {
    if (!puzzle || ended.current) return
    const h = [...historyRef.current, { id: puzzle.id, rating: puzzle.rating, solved }]
    historyRef.current = h
    setHistory(h)
    if (h.filter((e) => !e.solved).length >= SPRINT_STRIKES) return finish(h)
    show(h.length)
  }

  const strikes = history.filter((e) => !e.solved).length
  const score = history.length - strikes
  const left = endsAt ? endsAt - now : limit
  const card = <RunCard score={score} strikes={strikes} left={left} limit={limit} number={history.length + 1} rating={puzzle?.rating} best={best} />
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
      />
    )
  }
  return <SprintPuzzle puzzle={puzzle} settings={settings} coachHint={coachHint} card={card} go={quit} pills={pills} onDone={done} />
}

interface SprintPuzzleProps {
  puzzle: Puzzle
  settings: Settings
  coachHint: boolean
  card: ReactNode
  go: ReactNode
  pills: ReactNode
  onDone: (solved: boolean) => void
}

function SprintPuzzle({ puzzle, settings, coachHint, card, go, pills, onDone }: SprintPuzzleProps) {
  const color = playerColor(puzzle)
  const s = usePuzzleSolve(puzzle, settings.soundVolume, QUICK)
  const [result, setResult] = useState<boolean | null>(null)
  const [flipped, setFlipped] = useState(false)
  const [puzzleId, setPuzzleId] = useState(puzzle.id)
  if (puzzleId !== puzzle.id) {
    setPuzzleId(puzzle.id)
    setResult(null)
  }
  // No flip button, as on Rated: F flips.
  const flip = useCallback(() => setFlipped((f) => !f), [])
  useStepKeys(noStep, flip)
  // The run re-renders with every clock tick; the timer below mustn't restart each time.
  const onDoneRef = useRef(onDone)
  useEffect(() => {
    onDoneRef.current = onDone
  })

  // A short beat to see the last move (or the wrong one), then the next puzzle.
  useEffect(() => {
    if (result === null) return
    const t = setTimeout(() => onDoneRef.current(result), result ? 300 : QUICK.wrong)
    return () => clearTimeout(t)
  }, [result])

  const onMove = (move: { from: string; to: string; promotion?: string }) => {
    if (result !== null) return
    const r = s.play(move.from + move.to + (move.promotion ?? ''))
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
          mark={s.mark}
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
    />
  )
}
