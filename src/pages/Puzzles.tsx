import type { DrawShape } from '@lichess-org/chessground/draw'
import { HoldButton } from '../components/HoldButton'
import type { Key } from '@lichess-org/chessground/types'
import { Chess, type Square } from 'chess.js'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Board } from '../components/Board'
import { CoachFace } from '../components/CoachFace'
import { NavIcon, SolidIcon } from '../components/NavIcons'
import { PageHeader } from '../components/PageHeader'
import { CoachTop } from './play/CoachSetup'
import { NavItemIcon } from '../components/Sidebar'
import { PuzzleIcon } from '../components/PuzzleIcons'
import { Link } from '../components/Link'
import { TAB_ICONS } from '../components/Tabs'
import { TypedLine } from '../components/TypedLine'
import { Gear } from '../components/UserCard'
import { useMediaQuery } from '../hooks/useMediaQuery'
import type { RookMood } from '../lib/coach'
import { useDayPeople } from '../lib/daily'
import { dailyStory, dailyTask, storyPgn } from '../lib/dailyStories'
import type { Color } from '../lib/evaluation'
import { flyPoints } from '../lib/flyPoints'
import { useImmersive } from '../lib/immersive'
import { ANALYSE } from '../lib/nav'
import { MISTAKES_NAME } from '../lib/mistakeTypes'
import { canPlayOut, playItOut } from '../lib/practice'
import { writeSession } from '../lib/session'
import { dailyLine, nextRatedLine, nextThemeLine } from '../lib/puzzleData'
import { levelUpNow } from '../lib/myXp'
import { THEME_KEYS } from '../lib/puzzleThemes'
import { dailyNumber, dayDate, dayNumber, DIFFICULTY, localDayNumber, mainTheme, numberedDay, parsePuzzleLine, playerColor, positionAfter, puzzleGoal, solvedLine, themeLabels, themeName, type Difficulty, type Puzzle } from '../lib/puzzles'
import { dailyDone, dailySlip, loadProgress, recordDay, recordRated, saveProgress, startRated, type PuzzleProgress } from '../lib/puzzleStore'
import { dailyNo, isPuzzleHub, navigate, puzzleTab, puzzleTheme, usePathname, type PuzzleTab } from '../lib/router'
import type { Settings } from '../lib/settings'
import { solveWords } from '../lib/solveWords'
import { playSound } from '../lib/sound'
import { useStoreVersion } from '../lib/syncBus'
import { logUse } from '../lib/usage'
import { DailyCongrats } from './puzzles/DailyCongrats'
import { DailyPictureWindow, DailySend } from './puzzles/DailyShare'
import { DailyBar, DailyDays, DailyFacts, DailyLayout, DailyNote, DailyStory, DailyTalkKey, DailyTop, useToday, WrongMove, type LayoutProps } from './puzzles/Daily'
import { PuzzleFacts, RatedScore, RecentResults, type Fact } from './puzzles/Rated'
import { PuzzleHub } from './puzzles/Start'
import { MistakesView } from './puzzles/Mistakes'
import { analysePuzzle, AnimationsSwitch, LEFT_KEY, type LeftPuzzle, CassieFace, clockFace, EmptyBoard, CoachHintSwitch, FloatingArrows, FocusClose, GearFan, lastMoveOf, PuzzleCoach, PuzzleLayout, SettingsMenu, sideName, usePresence, usePuzzleFocus, usePuzzleSolve, useStepKeys, type Tone, type Update, type ViewProps } from './puzzles/shared'
import { SprintView } from './puzzles/Sprint'

interface Props {
  settings: Settings
  updateSettings: (patch: Partial<Settings>) => void
  /** A game or position has been put in the session: show it in Analysis. */
  onOpenAnalysis: () => void
}

/** Puzzles: rated Lichess puzzles, Puzzle Sprint, today's daily puzzle, and your own mistakes. */
export function PuzzlesPage({ settings, updateSettings, onOpenAnalysis }: Props) {
  const pathname = usePathname()
  const tab = puzzleTab(pathname)
  // One theme's puzzles (/puzzles/themes/fork); a theme we don't know shows the list.
  const theme = tab === 'themes' ? puzzleTheme(pathname) : null
  const known = theme && THEME_KEYS.has(theme) ? theme : null
  // Plain /puzzles is where the modes start (on a phone too, in one column). A mode opens on its own, with Back to it.
  const phone = useMediaQuery('(max-width: 1140px)')
  // The front's tabs; a theme we don't know shows the Themes tab.
  const hub = isPuzzleHub(pathname) || (tab === 'themes' && !known)
  useImmersive(phone && !hub)
  const [progress, setProgress] = useState(loadProgress)
  // A sync pass brought progress from the account: carry on from it.
  const version = useStoreVersion('puzzles')
  const [loadedVersion, setLoadedVersion] = useState(version)
  if (version !== loadedVersion) {
    setLoadedVersion(version)
    setProgress(loadProgress())
  }
  const update: Update = useCallback((change) => {
    setProgress((p) => {
      const next = change(p)
      saveProgress(next)
      return next
    })
  }, [])

  // Desktop: the panel's top says which mode this is, with Back to the start page (a phone has its page bar). The
  // start page has no panel, so no top.
  const head = phone || hub ? null : <PanelHead tab={tab} theme={known} />
  // Phones: room in the page bar for a mode's own button (Rated's settings).
  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null)
  const props: ViewProps = { progress, update, settings, updateSettings, head, headerSlot, onOpenAnalysis }
  return (
    <div className={`play-page puzzles-page ${hub ? '' : 'solving'}`}>
      {/* Desktop has the page's name at the top of the panel, so the board gets the height. */}
      {/* Phones: a mode's bar has Back; the start page has no bar. */}
      {/* A mode on a phone has the game pages' top (Back, the logo, its settings; Rated only a bare arrow and its settings); the list of themes, a page bar. */}
      {!hub && phone ? (
        <CoachTop back={known ? { to: '/puzzles/themes', name: 'Puzzle themes' } : { to: '/puzzles', name: 'Puzzles' }} plain>
          <span ref={setHeaderSlot} className="page-header-slot" />
        </CoachTop>
      ) : (
        !hub && (
          <PageHeader phoneOnly title="Puzzles" back="/puzzles" phoneTitle={MODE_NAMES[tab]}>
            <span ref={setHeaderSlot} className="page-header-slot" />
          </PageHeader>
        )
      )}
      {hub ? (
        <PuzzleHub tab={tab === 'themes' || tab === 'history' || tab === 'dashboard' ? tab : 'front'} progress={progress} settings={settings} />
      ) : (
        <>
          {tab === 'rated' && <RatedView {...props} />}
          {tab === 'sprint' && <SprintView {...props} />}
          {tab === 'daily' && <DailyView {...props} />}
          {tab === 'mistakes' && <MistakesView {...props} />}
          {tab === 'themes' && known && <RatedView key={known} {...props} theme={known} />}
        </>
      )}
    </div>
  )
}

const MODE_NAMES: Record<PuzzleTab, string> = { rated: 'Rated puzzles', sprint: 'Puzzle Sprint', daily: 'Daily puzzle', mistakes: MISTAKES_NAME, themes: 'Puzzle themes', dashboard: 'Puzzle dashboard', history: 'Puzzle history' }

/** The top of the panel: the mode's name with Back to the start page; a theme's name with Back to the themes. */
function PanelHead({ tab, theme }: { tab: PuzzleTab; theme: string | null }) {
  return (
    <div className="panel-top">
      <div className="panel-top-side">
        <Link to={theme ? '/puzzles/themes' : '/puzzles'} className="icon-btn" aria-label={theme ? 'Back to Puzzle themes' : 'Back to Puzzles'} title={theme ? 'Back to Puzzle themes' : 'Back to Puzzles'}>
          <NavIcon name="back" />
        </Link>
      </div>
      <h1 className="panel-title">
        <svg className="line-icon panel-title-icon" viewBox="0 0 24 24" aria-hidden>
          {TAB_ICONS[tab]}
        </svg>
        {theme ? themeName(theme) : MODE_NAMES[tab]}
      </h1>
      <div className="panel-top-side end" />
    </div>
  )
}

const signed = (n: number) => (n >= 0 ? `+${n}` : `−${-n}`)

function takeLeft(theme: string | null): LeftPuzzle | null {
  try {
    const left = JSON.parse(sessionStorage.getItem(LEFT_KEY) ?? 'null') as LeftPuzzle | null
    sessionStorage.removeItem(LEFT_KEY)
    return left && typeof left.line === 'string' && left.theme === theme ? left : null
  } catch {
    return null
  }
}

/** Rated puzzles; with a `theme`, puzzles of that kind near your rating instead. */
function RatedView({ progress, update, settings, head, headerSlot, onOpenAnalysis, theme }: ViewProps & { theme?: string }) {
  const [left] = useState(() => takeLeft(theme ?? null))
  // Back from Analysis to a puzzle that had counted: it opens on its solution, with Next puzzle.
  const [done, setDone] = useState(() => Boolean(left && !left.replay && progress.current?.line === left.line && progress.current.result))
  // Resume the puzzle on the board if it hasn't counted yet (or you're back to it); otherwise fetch the next one.
  const [line, setLine] = useState<string | null>(() => (left && (left.replay || done) ? left.line : progress.current && !progress.current.result ? progress.current.line : null))
  // A past puzzle opened from its pill: played again, not counted.
  const [replay, setReplay] = useState(() => Boolean(left?.replay))
  // Each opening starts the puzzle afresh, even the one already on the board.
  const [opened, setOpened] = useState(0)
  const [error, setError] = useState(false)
  const progressRef = useRef(progress)
  useEffect(() => {
    progressRef.current = progress
  }, [progress])

  // The next puzzle is fetched while you solve this one, so Next puzzle is instant: near your rating (moved by the
  // difficulty you picked), and of the theme if there is one.
  const upcoming = useRef<{ line: Promise<string>; difficulty: Difficulty } | null>(null)
  const fetchNext = useCallback(
    (exclude: string[]) => {
      const { rating, seen, prefs } = progressRef.current
      const base = rating + DIFFICULTY[prefs.difficulty].offset
      const line = theme ? nextThemeLine(theme, base, [...seen, ...exclude]) : nextRatedLine(base, [...seen, ...exclude])
      upcoming.current = { line, difficulty: prefs.difficulty }
    },
    [theme],
  )

  const next = useCallback(() => {
    setError(false)
    // Fetched ahead for another difficulty (changed since): fetch again.
    if (upcoming.current?.difficulty !== progressRef.current.prefs.difficulty) fetchNext([])
    const line = upcoming.current!.line
    upcoming.current = null
    line.then(
      (l) => {
        update((p) => startRated(p, l))
        setReplay(false)
        setDone(false)
        setLine(l)
        fetchNext([l.split(' ')[0]])
      },
      () => {
        setLine(null)
        setError(true)
      },
    )
  }, [update, fetchNext])

  // Back from a past puzzle to the one you hadn't finished: it starts again from its first move, and still counts.
  const backToWaiting = useCallback(() => {
    const waiting = progressRef.current.current
    if (!waiting || waiting.result) return false
    setReplay(false)
    setDone(false)
    setLine(waiting.line)
    setOpened((n) => n + 1)
    return true
  }, [])
  const goNext = useCallback(() => {
    if (!(replay && backToWaiting())) next()
  }, [next, replay, backToWaiting])

  // First visit: fetch a puzzle, or (resuming one) fetch the one after it.
  const fetched = useRef(false)
  useEffect(() => {
    if (fetched.current) return
    fetched.current = true
    if (line) fetchNext([line.split(' ')[0]])
    else next()
  }, [line, next, fetchNext])

  const puzzle = line ? parsePuzzleLine(line) : null
  if (!puzzle)
    return (
      <PuzzleLoading
        settings={settings}
        head={theme ? head : null}
        error={error}
        onRetry={next}
        label="Rated puzzle"
        score={<RatedScore progress={progress} />}
        recent={<RecentResults recent={progress.recent} playing={Boolean(progress.current && !progress.current.result)} />}
      />
    )
  const current = progress.current?.line === line ? progress.current : undefined
  const delta = current?.delta
  // A rated puzzle that hasn't counted yet: it waits while a past one is on the board.
  const waiting = Boolean(progress.current && !progress.current.result)
  const reopen = (l: string) => {
    setReplay(true)
    setDone(false)
    setLine(l)
    setOpened((n) => n + 1)
  }
  const setPrefs = (patch: Partial<PuzzleProgress['prefs']>) => update((p) => ({ ...p, prefs: { ...p.prefs, ...patch } }))
  // Off to Analysis or Play it out: this puzzle is the one to come back to.
  const leave = () => {
    if (!line) return
    try {
      sessionStorage.setItem(LEFT_KEY, JSON.stringify({ line, replay, theme: theme ?? null } satisfies LeftPuzzle))
    } catch {
      // Storage blocked: coming back brings the next puzzle.
    }
  }

  return (
    <Solver
      key={opened}
      kind="rated"
      puzzle={puzzle}
      settings={settings}
      // Rated's panel opens with the puzzle itself; a theme keeps its name, with Back to the themes.
      head={theme ? head : null}
      counted={replay || Boolean(current?.result)}
      replayed={replay}
      onResult={(won) => !replay && update(() => recordRated(progressRef.current, won))}
      onNext={goNext}
      // A past puzzle stays on the board once solved, so you can look at it or analyse it.
      autoNext={progress.prefs.autoNext && !replay}
      coachHint={progress.prefs.coachHint}
      animations={progress.prefs.animations && !progress.prefs.autoNext}
      onAnalyse={(played) => {
        leave()
        analysePuzzle(puzzle, played, onOpenAnalysis)
      }}
      onLeave={leave}
      finished={done && current?.result ? (current.result === 'solved' ? 'solved' : 'seen') : undefined}
      points={!replay && delta != null && delta > 0 ? signed(delta) : undefined}
      solveWords={(mate) => solveWords(puzzle.moves.length / 2, mate)}
      missNote={replay ? undefined : 'This puzzle now counts as a miss.'}
      score={(_, held) => <RatedScore progress={progress} delta={delta} held={held} />}
      rated={{
        recent: <RecentResults recent={progress.recent} playing={waiting} open={replay ? line : null} onOpen={reopen} onBack={replay ? backToWaiting : undefined} />,
        facts: (seconds) => <PuzzleFacts facts={[['theme', 'Theme', theme ? themeName(theme) : mainTheme(puzzle.themes)], ['difficulty', 'Difficulty', num(puzzle.rating)], ...(seconds === null ? [] : [['clock', 'Time', clockFace(seconds)] as Fact])]} />,
        nextLabel: replay && waiting ? 'Resume' : 'Next puzzle',
        nextTitle: replay && waiting ? 'Back to your puzzle' : undefined,
        menu: (
          <>
            <label className="pref-row">
              <span>Difficulty</span>
              <select className="pref-select" value={progress.prefs.difficulty} onChange={(e) => setPrefs({ difficulty: e.target.value as Difficulty })}>
                {(Object.keys(DIFFICULTY) as Difficulty[]).map((d) => (
                  <option key={d} value={d}>
                    {DIFFICULTY[d].label}
                  </option>
                ))}
              </select>
            </label>
            <label className="pref-row">
              <span>Rated</span>
              <span className="switch">
                <input type="checkbox" checked={progress.prefs.rated} onChange={(e) => setPrefs({ rated: e.target.checked })} />
                <span className="switch-track" />
              </span>
            </label>
            <label className="pref-row">
              <span>Jump to next puzzle</span>
              <span className="switch">
                <input type="checkbox" checked={progress.prefs.autoNext} onChange={(e) => setPrefs({ autoNext: e.target.checked })} />
                <span className="switch-track" />
              </span>
            </label>
            <CoachHintSwitch progress={progress} update={update} />
            <AnimationsSwitch progress={progress} update={update} off={progress.prefs.autoNext} />
          </>
        ),
        headerSlot,
      }}
    />
  )
}

/**
 * Rated while its puzzle loads (or can't): the page as it will be, so nothing moves when the puzzle comes.
 * The numbers beside the board (`score`) and the last results (`recent`) are there from the first frame; the board is
 * bare, Hint and the arrows wait, and the coach says what's happening (with Retry in Hint's place if the puzzle can't
 * load).
 */
function PuzzleLoading({ settings, head, error, onRetry, label, score, recent }: { settings: Settings; head: ReactNode; error: boolean; onRetry: () => void; label: string; score: ReactNode; recent?: ReactNode }) {
  const phone = useMediaQuery('(max-width: 1140px)')
  const focused = usePuzzleFocus(phone)
  const say = error ? 'Couldn’t load puzzles. Check your connection.' : 'Loading a puzzle…'
  const go = (
    <div className="rp-go">
      {error ? (
        <button className="rp-morph" onClick={onRetry}>
          <span className="rp-morph-from">Retry</span>
        </button>
      ) : (
        <button className="rp-morph" disabled aria-label="Hint">
          <span className="rp-morph-from" aria-hidden>
            <PuzzleIcon name="hint" />
            Hint
          </span>
        </button>
      )}
    </div>
  )
  const arrows = (
    <span className="rp-steps">
      <button className="icon-btn rp-step" disabled aria-label="Previous move">
        <NavIcon name="prev" />
      </button>
      <button className="icon-btn rp-step" disabled aria-label="Next move">
        <NavIcon name="next" />
      </button>
    </span>
  )
  return (
    <PuzzleLayout
      className="puzzle-rated rated-page"
      head={null}
      bare
      above={
        !focused && (
          <header className="home-top start-coach rp-coach" role="status">
            <div className="home-coach">
              <span className="home-coach-face">
                <CoachFace happy={false} moodKey="loading" />
              </span>
              <div className="home-welcome">
                <h1>{say}</h1>
              </div>
            </div>
          </header>
        )
      }
      board={<EmptyBoard settings={settings} bare />}
    >
      {phone ? (
        <>
          <div className="rp-under-board">
            {recent}
            {score}
          </div>
          <div className="rp-bar-foot">{go}</div>
          <FloatingArrows>{arrows}</FloatingArrows>
        </>
      ) : (
        <>
          <div className="rp-top">
            {!focused && head}
            <GearFan focused={focused}>
              <button className="icon-btn panel-gear rp-gear" disabled aria-label="Puzzle settings">
                <Gear />
              </button>
            </GearFan>
          </div>
          {go}
          {score}
          {focused && (
            <div className="rp-focus-row" role="status">
              <p className="rp-turn rp-focus-turn">{error ? say : label}</p>
            </div>
          )}
          {recent}
          {focused && <FocusClose />}
          <div className="rp-nav">
            <span className="rp-nav-gap" />
            {arrows}
          </div>
        </>
      )}
    </PuzzleLayout>
  )
}

const num = (n: number) => n.toLocaleString('en-US')

/**
 * The daily puzzle: the same one for everyone each (UTC) day, tried as often as you like. Today's opens first; the calendar
 * opens any earlier day's, which counts for the calendar but not as the day's own.
 */
function DailyView({ progress, update, settings, headerSlot, onOpenAnalysis }: ViewProps) {
  const phone = useMediaQuery('(max-width: 1140px)')
  const { today, nextIn } = useToday()
  // The one you came to stays on the board when the next day's comes. An address with a number (/daily/75) is that day's.
  const [came] = useState(today)
  const no = dailyNo(usePathname())
  const day = no === null ? came : Math.min(numberedDay(no), today)
  const [lines, setLines] = useState<Record<number, string>>({})
  const [error, setError] = useState(false)
  const load = useCallback(
    () =>
      void dailyLine(dayDate(day)).then(
        (line) => setLines((l) => ({ ...l, [day]: line })),
        () => setError(true),
      ),
    [day],
  )
  useEffect(load, [load])
  const retry = () => {
    setError(false)
    load()
  }
  const [calendar, setCalendar] = useState(false)
  const [sharing, setSharing] = useState<'picture' | 'send' | null>(null)
  // The day just solved, until its congrats have been seen.
  const [congrats, setCongrats] = useState<number | null>(null)
  const seenCongrats = useCallback(() => setCongrats(null), [])

  const line = lines[day]
  const puzzle = line ? parsePuzzleLine(line) : null
  const result = progress.dailyLog?.[day]?.result
  const over = Boolean(result)
  const solved = result === 'solved'
  const people = useDayPeople(day, solved)
  const pick = (to: number) => {
    setError(false)
    setCongrats(null)
    if (to !== day) navigate(to === came ? '/puzzles/daily' : `/daily/${dailyNumber(to)}`, { replace: true })
  }
  const picture = puzzle && {
    no: dailyNumber(day),
    date: dayDate(day).getUTCDate(),
    fen: positionAfter(puzzle, puzzle.moves.slice(0, 1)).fen(),
    turn: playerColor(puzzle),
    task: dailyTask(puzzle).replace(/\.$/, ''),
    how: !over ? ('open' as const) : solved ? ('solved' as const) : ('missed' as const),
  }
  const top = {
    task: error && !puzzle ? 'Couldn’t load the puzzle.' : puzzle ? dailyTask(puzzle) : '',
    day,
    onDays: () => setCalendar(true),
    onPicture: picture && (() => setSharing('picture')),
    onSend: picture && (() => setSharing('send')),
  }
  const story = puzzle && dailyStory(day, puzzle, progress.prefs.coachHint)
  // The whole game it's from, in Game review: only once it's over, as it gives the answer away.
  const game = over && story ? storyPgn(story) : null
  const said = {
    story,
    over,
    solved,
    onGame: game
      ? () => {
          writeSession({ pgn: game, orientation: playerColor(puzzle!), currentPly: 0, evals: {}, watching: true, review: true, from: location.pathname })
          onOpenAnalysis()
        }
      : undefined,
  }
  const parts = {
    phone,
    top: phone ? <DailyBar {...top} slot={headerSlot} /> : <DailyTop {...top} />,
    facts: (
      <DailyFacts over={over} solved={solved} people={people} nextIn={day === today ? nextIn : null}>
        {phone && <DailyTalkKey key={day} day={day} over={over} people={people} />}
      </DailyFacts>
    ),
    card: (wrong: boolean) => (
      <>
        {phone ? <DailyNote key={day} {...said} task={top.task} wrong={wrong} /> : <DailyStory key={day} {...said} day={day} people={people} />}
        {congrats === day && <DailyCongrats day={day} onShare={() => setSharing('send')} onClose={seenCongrats} />}
        {sharing === 'picture' && picture && <DailyPictureWindow picture={picture} onClose={() => setSharing(null)} />}
        {sharing === 'send' && <DailySend no={dailyNumber(day)} onClose={() => setSharing(null)} />}
      </>
    ),
  }
  // (Out here, so it goes as windows do while the day you picked comes in under it.)
  const days = calendar && <DailyDays progress={progress} day={day} today={today} onPick={pick} onClose={() => setCalendar(false)} />
  if (!puzzle)
    return (
      <>
        {days}
        <DailyLayout
          {...parts}
          card={parts.card(false)}
          board={<EmptyBoard settings={settings} bare />}
          foot={
            <button className="rp-btn" onClick={retry} disabled={!error}>
              {!error && <PuzzleIcon name="hint" />}
              {error ? 'Try again' : 'Hint'}
            </button>
          }
        />
      </>
    )
  return (
    <>
      {days}
      <Solver
        kind="daily"
        coachHint={progress.prefs.coachHint}
        animations={progress.prefs.animations}
        key={`${day}:${puzzle.id}`}
        puzzle={puzzle}
        settings={settings}
        head={null}
        counted={over}
        finished={result}
        onSlip={() => update((p) => dailySlip(p, day))}
        onResult={(won) => update((p) => dailyDone(p, day, won ? 'solved' : 'seen', dayNumber(new Date()), line))}
        onSolved={() => {
          update((p) => recordDay(p, localDayNumber(new Date())))
          setCongrats(day)
        }}
        onAnalyse={(played) => analysePuzzle(puzzle, played, onOpenAnalysis)}
        score={() => null}
        daily={parts}
      />
    </>
  )
}

interface SolverProps {
  kind: 'rated' | 'daily'
  puzzle: Puzzle
  settings: Settings
  /** The coach says what there is to win (Coach hint). */
  coachHint: boolean
  /** The solving piece rocks, or a mated king falls (Piece animations); never when the next puzzle comes by itself. */
  animations: boolean
  head: ReactNode
  /** The mode's numbers (the rating, or the day), with the clock beside them where it's handed one (phones). `held`:
   * the points just earned are still on the board (RatedScore). */
  score: (clock: ReactNode, held: boolean) => ReactNode
  /** The result has already counted (a refresh after a wrong move, or today's daily done). */
  counted: boolean
  /** A past puzzle played again: solving it earns no XP. */
  replayed?: boolean
  /** The first outcome: a wrong move or a hint (false), or solved cleanly (true). */
  onResult: (won: boolean) => void
  /** The daily's: a wrong move, or a hint. It costs nothing, but it wasn't in one go. */
  onSlip?: () => void
  /** Solved by you, cleanly or not (for the day streak). */
  onSolved?: () => void
  /** Another puzzle (rated); none for the daily. */
  onNext?: () => void
  /** Go to the next puzzle by itself after a solve. */
  autoNext?: boolean
  onAnalyse: (played: string[]) => void
  /** What a clean solve earned ("+12"): it shows on the square the piece left, then flies to the rating. */
  points?: string
  /** What to say about that solve, with its points (solveWords.ts). */
  solveWords?: (mate: boolean) => string
  /** What a wrong move costs, said after "Try again." */
  missNote?: string
  /** Options, opened from the foot of the panel. */
  prefs?: ReactNode
  /**
   * Rated's page: the coach over the board with the clock; beside the board, no panel: Hint (`nextLabel` once it's over;
   * `nextTitle` says it in full), `score`, and the move arrows at the board's foot, with `recent` over them; under
   * `score`, the puzzle's `facts` once it's over (`seconds`: how long it took; null for one opened again after, whose time
   * isn't known). A settings button (at the top right, or in the phone's page bar, `headerSlot`) opens `menu`.
   */
  rated?: { recent?: ReactNode; facts?: (seconds: number | null) => ReactNode; menu?: ReactNode; headerSlot?: HTMLElement | null; nextLabel: string; nextTitle?: string }
  /** The daily's page (DailyLayout), all but the board and the foot. No try counts against you: only solving it does, or seeing the solution. */
  daily?: Omit<LayoutProps, 'board' | 'card' | 'foot'> & { card: (wrong: boolean) => ReactNode }
  /** Done before, and how: it opens on its solution and says so. */
  finished?: 'solved' | 'seen'
  /** Off to Play it out (Analyse has `onAnalyse`): Rated keeps the puzzle to come back to. */
  onLeave?: () => void
}

/** How long this puzzle has been on the board, in seconds, counting while `running`; and a way to start it again. */
function useSolveSeconds(id: string, running: boolean): [number, () => void] {
  const [clock, setClock] = useState({ id, seconds: 0 })
  if (clock.id !== id) setClock({ id, seconds: 0 })
  useEffect(() => {
    if (!running) return
    const t = setInterval(() => setClock((c) => ({ ...c, seconds: c.seconds + 1 })), 1000)
    return () => clearInterval(t)
  }, [id, running])
  const reset = useCallback(() => setClock((c) => ({ ...c, seconds: 0 })), [])
  return [clock.id === id ? clock.seconds : 0, reset]
}

const PIECES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }

/**
 * Solving a Lichess puzzle at your own pace (Rated and Daily). The rook says what to look for and how each
 * move went; the numbers, the clock and one clear next step follow. On a phone the rook's line sits over the
 * board and the rest under it, in the same order.
 */
function Solver({ kind, puzzle, settings, coachHint, animations, head, score, counted, replayed, onSlip, onResult, onSolved, onNext, autoNext, onAnalyse, points, solveWords: wordsFor, missNote, prefs, rated, daily, finished, onLeave }: SolverProps) {
  const phone = useMediaQuery('(max-width: 1140px)')
  // Focus is for pages with a settings button to keep it behind (Rated, the themes; not Daily).
  const focused = usePuzzleFocus(phone) && Boolean(rated?.menu)
  const color = playerColor(puzzle)
  const s = usePuzzleSolve(puzzle, settings.soundVolume, undefined, Boolean(finished))
  const [flipped, setFlipped] = useState(false)
  const [hint, setHint] = useState<number | null>(null)
  // Daily: a hint was used, so the solution is offered.
  const [helped, setHelped] = useState(false)
  const [options, setOptions] = useState(false)
  const closeOptions = useCallback(() => setOptions(false), [setOptions])
  const menuShown = usePresence(options, 140)
  const [seconds, resetClock] = useSolveSeconds(puzzle.id, !s.over)
  // Tried again once it was over: nothing counts, and its clock is the new try's.
  const [redo, setRedo] = useState(false)
  // The puzzle whose result has been reported (it counts once).
  const [reported, setReported] = useState<string | null>(counted ? puzzle.id : null)
  // A solve that has just counted: its points are on the board, or on their way to the rating.
  const [flying, setFlying] = useState(false)
  const [puzzleId, setPuzzleId] = useState(puzzle.id)
  if (puzzleId !== puzzle.id) {
    setPuzzleId(puzzle.id)
    setHint(null)
    setRedo(false)
    setReported(counted ? puzzle.id : null)
    setFlying(false)
  }
  // Anything else you do (a step back, the same puzzle again) and the points just count.
  if (flying && (s.viewing || !s.solve.solved)) setFlying(false)
  const held = flying && Boolean(points)
  const flight = useRef<(() => void) | null>(null)
  useEffect(() => {
    if (!held) return
    return () => {
      flight.current?.()
      flight.current = null
    }
  }, [held])
  const report = (won: boolean) => {
    if (reported === puzzle.id) return
    setReported(puzzle.id)
    onResult(won)
  }
  const flip = useCallback(() => setFlipped((f) => !f), [])
  useStepKeys(s.step, flip)

  // After a solve, the next puzzle comes by itself when that's switched on.
  useEffect(() => {
    if (!s.solve.solved || !autoNext || !onNext) return
    // (A level reached with it is shown on this board first: components/LevelUp.tsx.)
    const t = setTimeout(onNext, levelUpNow() ? 4400 : 1000)
    return () => clearTimeout(t)
  }, [s.solve.solved, autoNext, onNext])

  const onMove = (move: { from: string; to: string; promotion?: string }) => {
    const result = s.play(move.from + move.to + (move.promotion ?? ''))
    if (!result) return
    setHint(null)
    if (result === 'wrong') {
      playSound('fail', settings.soundVolume)
      if (daily) onSlip?.()
      else report(false)
    } else if (result === 'solved') {
      playSound('success', settings.soundVolume)
      // Only a solve that counts now: not one played again, or solved after a miss.
      if (animations && !autoNext && reported !== puzzle.id && settings.animation !== 'none' && !matchMedia('(prefers-reduced-motion: reduce)').matches) setFlying(true)
      report(true)
      onSolved?.()
      logUse('puzzle_solved', replayed || redo ? 'again' : kind)
    }
  }

  const hintSquare = hint !== null && hint === s.solve.played.length && s.yourTurn ? puzzle.moves[hint].slice(0, 2) : null
  // Hint, twice: first the piece to move, then the move itself (one move, and you carry on from there).
  const onHint = () => {
    report(false)
    if (!hintSquare) return setHint(s.solve.played.length)
    setHint(null)
    s.show()
  }

  const again = () => {
    setHint(null)
    setRedo(true)
    resetClock()
    s.restart()
  }

  const orientation: Color = flipped ? (color === 'white' ? 'black' : 'white') : color
  const toMove = `${sideName(color)} to move`
  const hintPiece = hintSquare ? new Chess(s.node.fen).get(hintSquare as Square)?.type : undefined
  const pieceName = hintPiece ? PIECES[hintPiece] : 'piece'
  // Solved now, or opened again after solving it.
  const solved = s.solve.solved || (finished === 'solved' && s.solve.revealed)
  const say: { tone: Tone; label: string; line: string; mood: RookMood } = solved
    ? { tone: 'good', label: 'Solved', line: solvedLine(puzzle), mood: s.solve.failed ? 'pleased' : 'proud' }
    : hintSquare
      ? { tone: 'turn', label: toMove, line: `This ${pieceName} has the move.`, mood: 'thinking' }
      : s.wrong || s.lastResult === 'wrong'
        ? { tone: 'bad', label: 'Not that one', line: missNote && !redo ? `Try again. ${missNote}` : 'Try again.', mood: 'ouch' }
        : s.lastResult === 'correct' && !s.viewing
          ? { tone: 'good', label: 'Best move', line: 'Keep going.', mood: 'pleased' }
          : { tone: 'turn', label: toMove, line: puzzleGoal(puzzle, coachHint), mood: 'neutral' }
  const coach = <PuzzleCoach {...say} color={color} moodKey={`${puzzle.id}:${s.solve.played.length}:${say.label}:${hintSquare ?? ''}`} />

  const took = !s.over ? undefined : finished && !redo ? null : seconds
  const clock = (
    <span className="puzzle-time" title="Time on this puzzle">
      <PuzzleIcon name="clock" />
      {clockFace(seconds)}
    </span>
  )
  const steps = (
    <>
      <HoldButton className={phone ? 'ctrl' : 'icon-btn panel-strip-end'} onStep={() => s.step('prev')} disabled={s.ply === 0} aria-label="Previous move" title="Previous move (←)">
        <NavIcon name="prev" />
      </HoldButton>
      <HoldButton className={phone ? 'ctrl' : 'icon-btn'} onStep={() => s.step('next')} disabled={s.ply >= s.lastPly} aria-label="Next move" title="Next move (→)">
        <NavIcon name="next" />
      </HoldButton>
    </>
  )
  const themes = themeLabels(puzzle.themes)
  const shapes: DrawShape[] = hintSquare ? [{ orig: hintSquare as Key, brush: 'suggest' }] : []

  const body = (s.over || (options && prefs)) && (
    <>
      {s.over && (
        <div className="puzzle-info">
          <ul className="theme-chips" aria-label="About this puzzle">
            {themes.map((t) => (
              <li key={t}>{t}</li>
            ))}
            <li>Rated {num(puzzle.rating)}</li>
          </ul>
        </div>
      )}
      {options && prefs}
    </>
  )
  const actions = (
    <div className="puzzle-acts">
      {s.over ? (
        <>
          <button className="ctrl" onClick={again} aria-label="Try it again" title="Try it again">
            <PuzzleIcon name="retry" />
          </button>
          {onNext && (
            <button className="ctrl" onClick={() => onAnalyse(s.solve.played)} aria-label="Analyse" title="Analyse">
              <PuzzleIcon name="analyse" />
            </button>
          )}
          {phone && steps}
          {onNext ? (
            <button className="btn accent-btn" onClick={onNext}>
              Next
              <NavIcon name="next" />
            </button>
          ) : (
            <button className="btn ghost" onClick={() => onAnalyse(s.solve.played)}>
              Analyse
            </button>
          )}
        </>
      ) : (
        <>
          <button className="btn ghost" onClick={onHint} disabled={!s.yourTurn} title={hintSquare ? 'Plays this one move for you.' : 'Shows the piece to move. The puzzle counts as a miss.'}>
            <PuzzleIcon name="hint" />
            {hintSquare ? 'Show the move' : 'Hint'}
          </button>
          {onNext && s.solve.failed && (
            <button className="btn ghost puzzle-skip" onClick={onNext}>
              Skip
            </button>
          )}
          {phone && steps}
        </>
      )}
    </div>
  )
  const strip = (
    <div className="panel-strip puzzle-strip">
      {prefs && (
        <button className={`icon-btn ${options ? 'active' : ''}`} onClick={() => setOptions((o) => !o)} aria-pressed={options} aria-label="Puzzle options" title="Puzzle options">
          <PuzzleIcon name="options" />
        </button>
      )}
      <button className="icon-btn" onClick={flip} aria-label="Flip board" title="Flip board (F)">
        <SolidIcon name="flip" />
      </button>
      {s.over && canPlayOut(s.node.fen) && (
        <button className="icon-btn strip-label" onClick={() => playItOut(s.node.fen, orientation)} title="Play this position on against the coach">
          <PuzzleIcon name="playout" />
          Play it out
        </button>
      )}
      {!phone && steps}
    </div>
  )

  const board = (
    <Board
      key={puzzle.id}
      fen={s.node.fen}
      orientation={orientation}
      lastMove={lastMoveOf(s.node)}
      shapes={shapes}
      theme={settings.boardTheme}
      coordinates={settings.coordinates}
      onMove={onMove}
      // Premoves on: your next move can be queued while the reply comes, and plays as it lands.
      locked={s.over || s.viewing || Boolean(s.wrong) || (!settings.premoves && !s.yourTurn)}
      premove={settings.premoves ? color : undefined}
      wrong={Boolean(s.wrong)}
      gain={held ? points : undefined}
      gainWords={held ? wordsFor?.(new Chess(s.node.fen).isCheckmate()) : undefined}
      onGain={(from) => points && (flight.current = flyPoints(points, from, () => setFlying(false)))}
      finish={animations && !autoNext && s.solve.solved && s.found}
    />
  )

  const arrows = (
    <span className="rp-steps">
      <HoldButton className="icon-btn rp-step" onStep={() => s.step('prev')} disabled={s.ply === 0} aria-label="Previous move" title="Previous move (←)">
        <NavIcon name="prev" />
      </HoldButton>
      <HoldButton className="icon-btn rp-step" onStep={() => s.step('next')} disabled={s.ply >= s.lastPly} aria-label="Next move" title="Next move (→)">
        <NavIcon name="next" />
      </HoldButton>
    </span>
  )

  if (daily) {
    const analyse = (
      <span className="rp-steps">
        <button className="icon-btn rp-step dp-analyse" onClick={() => onAnalyse(s.solve.played)} aria-label="Analyse" title="Analyse">
          <NavItemIcon item={ANALYSE} />
        </button>
      </span>
    )
    const wrong = !s.over && !hintSquare && (Boolean(s.wrong) || s.lastResult === 'wrong')
    const help = (
      <>
        <button
          className="rp-btn"
          disabled={!s.yourTurn || Boolean(hintSquare)}
          title="Shows the piece to move."
          onClick={() => {
            onSlip?.()
            setHelped(true)
            setHint(s.solve.played.length)
          }}
        >
          <PuzzleIcon name="hint" />
          Hint
        </button>
        {helped && (
          <button
            className="rp-btn"
            title="Shows the rest of the moves. The puzzle counts as not solved."
            onClick={() => {
              setHint(null)
              s.reveal()
              report(false)
            }}
          >
            <PuzzleIcon name="solution" />
            Solution
          </button>
        )}
        {wrong && !phone && <WrongMove />}
      </>
    )
    return (
      <DailyLayout
        {...daily}
        card={daily.card(wrong)}
        board={board}
        foot={
          s.over ? (
            <>
              {analyse}
              {arrows}
            </>
          ) : (
            help
          )
        }
      />
    )
  }

  if (rated) {
    // Only a clean solve is a solve. Opened again once done: how it counted.
    const clean = finished ? solved : s.solve.solved && !s.solve.failed
    const next = s.over && onNext
    // Whose move it is over the coach's line, or how it went once it's over.
    const turn = { label: s.over ? (clean ? 'Solved' : 'Missed') : toMove, tone: s.over ? (clean ? 'good' : 'bad') : '' }
    const gear = (
      <button className={`icon-btn panel-gear rp-gear ${options ? 'active' : ''}`} onClick={() => setOptions((o) => !o)} aria-expanded={options} aria-label="Puzzle settings" title="Puzzle settings">
        <Gear />
      </button>
    )
    const menu = rated.menu && menuShown && (
      <SettingsMenu open={options} onClose={closeOptions}>
        {rated.menu}
      </SettingsMenu>
    )
    const facts = took !== undefined && rated.facts?.(took)
    // On a computer the results are at the foot of the column beside the board.
    const below = !phone
    // Once it's over: Analyse (the Analysis board's icon) and Play it out (Cassie, the computer you play on against).
    // On a computer Rated's Play it out is round, like the arrows across from it, and says what it does as you point at it.
    const playOut = canPlayOut(s.node.fen) && (
      <button
        className={below ? 'rp-cassie' : 'rp-btn'}
        onClick={() => {
          onLeave?.()
          playItOut(s.node.fen, orientation)
        }}
        aria-label="Play against computer"
        title={below ? undefined : 'Play this position on against the computer'}
      >
        {below ? (
          <span className="rp-cassie-key">
            <CassieFace />
            <span className="rp-cassie-words">
              <span>Play against computer</span>
            </span>
          </span>
        ) : (
          <CassieFace />
        )}
      </button>
    )
    const afterActs = (
      <>
        <button className="rp-btn rp-analyse" onClick={() => onAnalyse(s.solve.played)} aria-label="Analyse">
          <NavItemIcon item={ANALYSE} />
          <span>Analyse</span>
        </button>
        {!below && playOut}
      </>
    )
    const { nextLabel, nextTitle } = rated
    const hintLabel = hintSquare ? 'Show the move' : 'Hint'
    // One pill: Hint on the left while you solve; once it's over it slides to the row's right end, widening into
    // Next, and Analyse and Play it out take the left (Rated on a computer: only Analyse, Play it out is across from the
    // arrows, where Skip waits after a miss). After a miss Try again is beside Play it out (on a phone, beside Next). Whose move it is, is at the row's
    // end while you solve; on a phone it goes under your rating, and Skip is where Next will land.
    const mover = !s.over && (
      <span className={`rp-mover ${color}`}>
        <i aria-hidden />
        {toMove}
      </span>
    )
    const redoButton = s.over && !clean && (
      <button className={below ? 'rp-cassie rp-redo' : 'rp-btn rp-again'} onClick={again} aria-label="Try again" title={below ? undefined : 'Try again'}>
        {below ? (
          <span className="rp-cassie-key">
            <PuzzleIcon name="retry" />
            <span className="rp-cassie-words">
              <span>Try again</span>
            </span>
          </span>
        ) : (
          <PuzzleIcon name="retry" />
        )}
      </button>
    )
    const acts = s.over && (
      <span className="rp-go-acts">
        {afterActs}
        {!below && redoButton}
      </span>
    )
    const skip = !s.over && onNext && s.solve.failed && (
      <button className={below ? 'rp-cassie' : 'rp-btn rp-skip-btn'} onClick={onNext}>
        {below ? <span className="rp-cassie-key rp-skip-key">Skip</span> : 'Skip'}
      </button>
    )
    const go = (
      <div className={`rp-go ${nextLabel === 'Resume' ? 'resume' : ''}`}>
        {next && <i className={`rp-glow ${settings.animation === 'none' ? 'still' : ''}`} aria-hidden />}
        {acts}
        <button
          className={`rp-morph ${next ? 'next' : ''} ${hintSquare ? 'wide' : ''}`}
          onClick={next ? onNext : onHint}
          disabled={!next && (s.over || !s.yourTurn)}
          aria-label={next ? (nextTitle ?? nextLabel) : hintLabel}
          title={next ? nextTitle : hintSquare ? 'Plays this one move for you.' : missNote && !redo ? 'Shows the piece to move. The puzzle counts as a miss.' : 'Shows the piece to move.'}
        >
          <span className="rp-morph-from" aria-hidden>
            <PuzzleIcon name="hint" />
            {hintLabel}
          </span>
          <span className="rp-morph-to" aria-hidden>
            {nextLabel}
          </span>
        </button>
        {!s.over && <span className="rp-go-end">{below ? mover : skip}</span>}
      </div>
    )
    return (
      <PuzzleLayout
        className="puzzle-rated rated-page"
        head={null}
        bare
        // The coach over the board, as Home greets you: its face (glad at a clean solve), what it has to say under how
        // it went (its card says whose move it is), and the clock at the row's end.
        above={
          !focused && (
            <header className="home-top start-coach rp-coach" role="status">
              <div className="home-coach">
                <span className="home-coach-face">
                  <CoachFace happy={clean} moodKey={`${puzzle.id}:${say.line}`} />
                </span>
                <div className="home-welcome">
                  {s.over && <p className={`rp-turn ${turn.tone}`}>{turn.label}</p>}
                  <h1 aria-label={say.line}>
                    <TypedLine text={say.line} />
                  </h1>
                </div>
                {!s.over && clock}
              </div>
            </header>
          )
        }
        board={board}
      >
        {phone ? (
          <>
            {rated.headerSlot &&
              rated.menu &&
              createPortal(
                <>
                  {gear}
                  {menu}
                </>,
                rated.headerSlot,
              )}
            <div className="rp-under-board">
              {rated.recent}
              {score(null, held)}
              {mover}
              {facts}
            </div>
            <div className="rp-bar-foot">{go}</div>
            <FloatingArrows>{arrows}</FloatingArrows>
          </>
        ) : (
          <>
            {/* Level with the coach: a theme's name with Back, and the settings button at the right, as on Play. */}
            <div className="rp-top">
              {!focused && head}
              {rated.menu && <GearFan focused={focused}>{gear}</GearFan>}
              {menu}
            </div>
            {go}
            {score(null, held)}
            {/* In focus, whose move it is (or how it went) and the clock come under the card. */}
            {focused && (
              <div className="rp-focus-row" role="status">
                <p className={`rp-turn rp-focus-turn ${turn.tone}`}>{turn.label}</p>
                {!s.over && clock}
              </div>
            )}
            {facts}
            {rated.recent}
            {focused && <FocusClose />}
            <div className="rp-nav">
              {below && (s.over ? playOut : skip)}
              {below && redoButton}
              <span className="rp-nav-gap" />
              {arrows}
            </div>
          </>
        )}
      </PuzzleLayout>
    )
  }

  return (
    <PuzzleLayout head={head} above={phone && coach} board={board}>
      {phone ? (
        <>
          {score(clock, held)}
          {actions}
          {strip}
          {body && <div className="puzzle-body">{body}</div>}
        </>
      ) : (
        <>
          {coach}
          {score(null, held)}
          <div className="panel-body puzzle-body">{body}</div>
          <div className="puzzle-time-row">{clock}</div>
          {actions}
          {strip}
        </>
      )}
    </PuzzleLayout>
  )
}
