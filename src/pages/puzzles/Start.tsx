import { useEffect, useRef, useState, type ReactNode } from 'react'
import { CoachFace } from '../../components/CoachFace'
import { useDailyPuzzle } from '../../components/DailyCard'
import { FixMark } from '../../components/HomeArt'
import { DailyIcon } from '../../components/HomeWidgets'
import { Link } from '../../components/Link'
import { PillTabs } from '../../components/PillTabs'
import { Flame } from '../../components/PuzzleIcons'
import { ScrollHandle } from '../../components/ScrollHandle'
import { TypedLine } from '../../components/TypedLine'
import { TAB_ICONS } from '../../components/Tabs'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { useMistakes } from '../../hooks/useMistakes'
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

/**
 * The line under the rated tile's rating: how the last rated puzzle moved it; once you've solved three or more in a
 * row, that run first, the two taking turns.
 */
function RatedLine({ progress }: { progress: PuzzleProgress }) {
  const { lastChange: change, streak, bestStreak, solved } = progress
  const changeLine = change ? (
    <span className={`rated-line ${change > 0 ? 'up' : 'down'}`}>
      {change > 0 ? '▲' : '▼'} {Math.abs(change)} <i>last puzzle</i>
    </span>
  ) : null
  // A run counts from three: it leads, then the change takes its turn. Below that, only the change.
  const runLine =
    streak >= 3 ? (
      <span className="rated-line">
        <Flame size={15} />
        {num(streak)} in a row {bestStreak > streak && <i>· best {num(bestStreak)}</i>}
      </span>
    ) : null
  const lines: ReactNode[] = [runLine, changeLine].filter((l) => l != null)
  if (!lines.length) lines.push(<span className="rated-line">{solved ? <i>{num(solved)} solved</i> : <i>Picked near your rating</i>}</span>)
  const [turn, setTurn] = useState(0)
  useEffect(() => {
    if (lines.length < 2) return
    const id = setInterval(() => setTurn((t) => t + 1), 4500)
    return () => clearInterval(id)
  }, [lines.length])
  const at = turn % lines.length
  // A fade as each takes its turn (keyed, so it starts again).
  return (
    <span key={at} className="rated-lines">
      {lines[at]}
    </span>
  )
}

/** The four modes as Home's tiles, square, two by two: rated puzzles first, in Play online's blues. */
function ModeTiles({ progress, waiting, fixed, done }: { progress: PuzzleProgress; waiting: number; fixed: boolean; done: ReturnType<typeof useDailyPuzzle>['done'] }) {
  const best = Math.max(0, ...Object.values(progress.sprintBest).map(Number))
  return (
    <nav className="home-grid start-grid" aria-label="Puzzle modes">
      <Link to="/puzzles/rated" className="home-card home-tile rated-tile">
        <strong>Rated puzzles</strong>
        <small>Your rating</small>
        {/* Your rating, big, and under it in turn how the last puzzle moved it and your run solved in a row. */}
        <span className="rated-score">
          <strong className="rated-num">{num(progress.rating)}</strong>
          <RatedLine progress={progress} />
        </span>
      </Link>
      <Link to="/puzzles/daily" className="home-card home-tile">
        <strong>Daily puzzle</strong>
        <small>{done === 'solved' ? 'Solved' : done === 'failed' ? 'Missed' : formatDay(Date.now() / 1000)}</small>
        {/* Home's daily-puzzle widget mark: the calendar page shaped like a piece, ticked once it's done. */}
        <span className="home-tile-art tile-daily" aria-hidden>
          <DailyIcon done={!!done} />
        </span>
      </Link>
      <Link to="/puzzles/sprint" className="home-card home-tile">
        <strong>Puzzle Sprint</strong>
        <small>{best ? `Best ${best}` : 'Against the clock'}</small>
        <span className="home-tile-art tile-bolt" aria-hidden>
          <svg viewBox="0 0 24 24">{TAB_ICONS.sprint}</svg>
        </span>
      </Link>
      {/* Its picture keeps still, as every tile's here does: the review's Blunder mark, fixed. */}
      <Link to="/puzzles/mistakes" className="home-card home-tile mistakes-tile">
        <strong>Fix your mistakes</strong>
        <small>{waiting ? `${num(waiting)} waiting` : fixed ? 'All fixed' : 'From your games'}</small>
        <span className="home-tile-art" aria-hidden>
          <FixMark />
        </span>
      </Link>
    </nav>
  )
}

/**
 * Puzzles, in Home's frame: the coach's line over the middle column, then the tabs across it (the dashboard, every
 * theme, your history, each its own address), then the tab. Beside it, as Home's right column, the four modes as
 * Home's tiles, and under them your weakest theme to practise next. Phones have it in one column, the modes a tab of
 * their own: the coach's line with its face at the right, then the tabs (Play first, pinned as you scroll), then the
 * tab: Play is the tiles and Practise next.
 */
export function PuzzleHub({ tab: at, progress, settings }: { tab: 'front' | 'dashboard' | 'themes' | 'history'; progress: PuzzleProgress; settings: Settings }) {
  const side = useRef<HTMLElement>(null)
  const phone = useMediaQuery('(max-width: 1000px)')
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
