import { useRef, type CSSProperties } from 'react'
import { boardColors } from '../../components/Board'
import { CoachFace } from '../../components/CoachFace'
import { useDailyPuzzle } from '../../components/DailyCard'
import { FixMark, MateBoard } from '../../components/HomeArt'
import { Words } from '../../components/HomePanel'
import { DailyIcon } from '../../components/HomeWidgets'
import { Link } from '../../components/Link'
import { PillTabs } from '../../components/PillTabs'
import { ScrollHandle } from '../../components/ScrollHandle'
import { TypedLine } from '../../components/TypedLine'
import { MISTAKES_NAME } from '../../lib/mistakeTypes'
import { TAB_ICONS } from '../../components/Tabs'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { useMistakes } from '../../hooks/useMistakes'
import { useBoardPrefs } from '../../lib/boardPrefs'
import { formatDay } from '../../lib/home'
import type { PuzzleProgress } from '../../lib/puzzleStore'
import { navigate } from '../../lib/router'
import type { Settings } from '../../lib/settings'
import { PuzzleDashboard } from './Dashboard'
import { HistoryBody, historySay } from './History'
import { PractiseNext } from './PractiseNext'
import { THEMES_SAY, ThemesBody } from './Themes'

const num = (n: number) => n.toLocaleString('en-US')

/** The front's tabs, each its own address: a phone's Play (the modes), the dashboard, every theme, and your history. */
type HubTab = 'play' | 'dashboard' | 'themes' | 'history'

/** Desktop has the modes beside the tabs, so three; a phone has them as a tab of their own, first. */
const DESK_TABS: [HubTab, string][] = [
  ['dashboard', 'Dashboard'],
  ['themes', 'Themes'],
  ['history', 'History'],
]
const PHONE_TABS: [HubTab, string][] = [['play', 'Play'], ...DESK_TABS]

/** Where each tab lives: plain /puzzles is a phone's Play and desktop's Dashboard. */
const DESK_PATHS: Record<HubTab, string> = { play: '/puzzles', dashboard: '/puzzles', themes: '/puzzles/themes', history: '/puzzles/history' }
const PHONE_PATHS: Record<HubTab, string> = { ...DESK_PATHS, dashboard: '/puzzles/dashboard' }

/** The four modes, two by two, in the pattern of Home's right column: the words at the top left, one still subject at the
 * bottom right. */
function ModeTiles({ progress, waiting, fixed, done }: { progress: PuzzleProgress; waiting: number; fixed: boolean; done: ReturnType<typeof useDailyPuzzle>['done'] }) {
  const best = Math.max(0, ...Object.values(progress.sprintBest).map(Number))
  const { boardTheme, palette } = useBoardPrefs()
  const squares = boardColors(boardTheme, palette)
  return (
    <nav className="hp-tiles" aria-label="Puzzle modes">
      <Link to="/puzzles/rated" className="hp-tile puzzles" style={{ '--sq-light': squares.light, '--sq-dark': squares.dark } as CSSProperties}>
        <Words name="Rated puzzles" line={`Rating ${Math.round(progress.rating)}`}>
          <MateBoard />
        </Words>
      </Link>
      {/* Home's daily-puzzle widget mark: the calendar page shaped like a piece, ticked once it's done. */}
      <Link to="/puzzles/daily" className="hp-tile daily">
        <Words name="Daily puzzle" line={done === 'solved' ? 'Solved' : done === 'failed' ? 'Missed' : formatDay(Date.now() / 1000)}>
          <DailyIcon done={!!done} />
        </Words>
      </Link>
      <Link to="/puzzles/sprint" className="hp-tile sprint">
        <Words name="Puzzle Sprint" line={best ? `Best ${best}` : 'Against the clock'}>
          <svg className="hp-bolt" viewBox="2.5 3 18 18" aria-hidden>
            {TAB_ICONS.sprint}
          </svg>
        </Words>
      </Link>
      {/* The review's Blunder mark, fixed. */}
      <Link to="/puzzles/mistakes" className="hp-tile mistakes">
        <Words name={MISTAKES_NAME} line={waiting ? `${num(waiting)} waiting` : fixed ? 'All fixed' : 'From your games'}>
          <FixMark />
        </Words>
      </Link>
    </nav>
  )
}

/**
 * Puzzles, in Home's frame: the coach's line over the middle column, then the tabs across it (the dashboard, every
 * theme, your history, each its own address), then the tab. Beside it, as Home's right column, the four modes in
 * Home's cards, and under them your weakest theme to practise next. Phones have it in one column, the modes a tab of
 * their own: the coach's line with its face at the right, then the tabs (Play first, pinned as you scroll), then the
 * tab: Play is the tiles and Practise next.
 */
export function PuzzleHub({ tab: at, progress, settings }: { tab: 'front' | 'dashboard' | 'themes' | 'history'; progress: PuzzleProgress; settings: Settings }) {
  const side = useRef<HTMLElement>(null)
  const phone = useMediaQuery('(max-width: 1140px)')
  const tab: HubTab = at === 'front' ? (phone ? 'play' : 'dashboard') : at
  // Above the tabs, where they'd sit unpinned: changing tab with them pinned brings the new one in from its top.
  const above = useRef<HTMLSpanElement>(null)
  const go = (t: HubTab) => {
    if (phone && above.current && above.current.getBoundingClientRect().top < 0) above.current.scrollIntoView({ block: 'start' })
    navigate((phone ? PHONE_PATHS : DESK_PATHS)[t])
  }
  const mistakes = useMistakes()
  const waiting = mistakes?.filter((m) => !progress.mistakesSolved.includes(m.id)).length ?? 0
  // None waiting once some are fixed: all fixed (found and loaded, so it isn't said before they're counted).
  const fixed = mistakes != null && progress.mistakesSolved.length > 0
  const { done } = useDailyPuzzle()

  // The coach's line, by tab. On Play and the dashboard, one thing worth doing today: today's puzzle, else your own mistakes,
  // else rated puzzles.
  const say =
    tab === 'themes'
      ? THEMES_SAY
      : tab === 'history'
        ? historySay(progress)
        : !done
          ? "Today's puzzle is waiting."
          : waiting
            ? `${num(waiting)} of your own mistakes are waiting. Fix a few?`
            : 'Ready? Rated puzzles are picked near your rating.'

  const tiles = <ModeTiles progress={progress} waiting={waiting} fixed={fixed} done={done} />
  const tabs = <PillTabs label="Puzzles" large className="hub-tabs" value={tab} options={phone ? PHONE_TABS : DESK_TABS} onChange={go} />
  const body = (
    <>
      {tab === 'play' && (
        <>
          {tiles}
          <PractiseNext progress={progress} settings={settings} />
        </>
      )}
      {tab === 'dashboard' && <PuzzleDashboard progress={progress} />}
      {tab === 'themes' && <ThemesBody progress={progress} />}
      {tab === 'history' && <HistoryBody progress={progress} settings={settings} />}
    </>
  )

  if (phone)
    return (
      <main className="phone-home puzzle-hub">
        <div className="phone-welcome">
          <div className="phone-welcome-text">
            <h1 aria-label={say}>
              <TypedLine text={say} />
            </h1>
          </div>
          <span className="phone-welcome-face">
            <CoachFace happy={false} moodKey={say} />
          </span>
        </div>
        <span ref={above} className="hub-tabs-mark" aria-hidden />
        {/* Pinned at the top as the tab scrolls. */}
        <div className="hub-tabs-bar">{tabs}</div>
        {body}
      </main>
    )

  return (
    <main className="home puzzle-hub">
      <div className="home-main">
        {/* The coach's word, as Home greets you: its face, then the line typed out beside it. */}
        <header className="home-top">
          <div className="home-coach">
            <span className="home-coach-face">
              <CoachFace happy={false} moodKey={say} />
            </span>
            <div className="home-welcome">
              <h1 aria-label={say}>
                <TypedLine text={say} />
              </h1>
            </div>
          </div>
        </header>
        {tabs}
        {body}
      </div>
      <aside ref={side} className="home-side" aria-label="Puzzle modes">
        {tiles}
        <PractiseNext progress={progress} settings={settings} />
      </aside>
      <ScrollHandle target={side} />
    </main>
  )
}
