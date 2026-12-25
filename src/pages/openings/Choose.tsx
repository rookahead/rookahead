// The openings to choose from, each with how far you are once you've started it.
import { Chess } from 'chess.js'
import { useEffect, useMemo, useRef, useState } from 'react'
import { CoachFace } from '../../components/CoachFace'
import { Link } from '../../components/Link'
import { MiniBoard } from '../../components/MiniBoard'
import { NavIcon } from '../../components/NavIcons'
import { FilterRow, FiltersOn, FiltersWindow, SearchBar } from '../../components/SearchBar'
import { NavItemIcon } from '../../components/Sidebar'
import { ALL_OPENINGS, courseState, OPENINGS, searchOpenings, type Course, type Opening, type OpeningProgress, type OpeningSearch, type OpeningSort } from '../../lib/courses'
import { KNIGHT } from '../../lib/nav'
import type { Settings } from '../../lib/settings'
import { KnownBar, sideName } from './parts'

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** The board after `n` of the opening's moves, from your side, the last one lit. */
function Thumb({ opening, n, settings }: { opening: Opening; n: number; settings: Settings }) {
  const { fen, last } = useMemo(() => {
    const chess = new Chess()
    let last: [string, string] | undefined
    for (const san of opening.moves.split(' ').slice(0, n)) {
      const m = chess.move(san)
      last = [m.from, m.to]
    }
    return { fen: chess.fen(), last }
  }, [opening, n])
  return <MiniBoard fen={fen} orientation={opening.side} theme={settings.boardTheme} lastMove={last} label={`The ${opening.name} on the board, from ${sideName(opening.side)}’s side`} />
}

/** An opening's card. Pointed at, its board plays the opening from the start, once, and stays on it. */
function Card({ opening, begun, settings }: { opening: Opening; begun?: { state: ReturnType<typeof courseState> }; settings: Settings }) {
  const all = opening.moves.split(' ').length
  const [n, setN] = useState(all)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const stop = () => {
    clearTimeout(timer.current)
    setN(all)
  }
  const play = (at: number) => {
    setN(at)
    if (at < all) timer.current = setTimeout(() => play(at + 1), at ? 420 : 260)
  }
  useEffect(() => () => clearTimeout(timer.current), [])
  const inside = (
    <>
      <Thumb opening={opening} n={n} settings={settings} />
      <span className="op-words">
        <strong>{opening.name}</strong>
        <small>{opening.about}</small>
        <b>{!opening.lines ? 'Soon' : begun ? `${begun.state.known}/${opening.lines} lines` : `${opening.lines} lines`}</b>
        {begun && <KnownBar known={begun.state.known} total={begun.state.total} />}
      </span>
    </>
  )
  const pointing = {
    onPointerEnter: (e: React.PointerEvent) => {
      if (e.pointerType !== 'mouse' || reduced()) return
      clearTimeout(timer.current)
      play(0)
    },
    onPointerLeave: stop,
  }
  return opening.lines ? (
    <Link to={`/openings/${opening.id}`} className="op-tile" {...pointing}>
      {inside}
    </Link>
  ) : (
    <div className="op-tile soon" {...pointing}>
      {inside}
    </div>
  )
}

const SORTS: [OpeningSort, string][] = [
  ['name', 'A to Z'],
  ['ours', 'Suggested'],
  ['low', 'Low rating'],
  ['high', 'High rating'],
]

/** What's been chosen in the filters, with its name. */
const chosen = ({ side, studying, sort }: OpeningSearch) =>
  [studying && ['studying', 'Studying'], side !== 'both' && ['side', sideName(side)], sort !== 'name' && ['sort', SORTS.find(([s]) => s === sort)![1]]].filter(Boolean) as ['studying' | 'side' | 'sort', string][]

/** Which openings and their order; nothing changes until they're applied. */
function Filters({ search, begun, onApply, onClose }: { search: OpeningSearch; begun: boolean; onApply: (s: OpeningSearch) => void; onClose: () => void }) {
  const [pick, setPick] = useState(search)
  return (
    <FiltersWindow none={!chosen(pick).length} onClear={() => setPick({ ...ALL_OPENINGS, find: pick.find })} onApply={() => onApply(pick)} onClose={onClose}>
      {begun && <FilterRow label="Show" value={pick.studying ? 'studying' : 'all'} options={[['all', 'All'], ['studying', 'Studying']]} onChange={(v) => setPick({ ...pick, studying: v === 'studying' })} />}
      <FilterRow label="You play" value={pick.side} options={[['both', 'Both'], ['white', 'White'], ['black', 'Black']]} onChange={(side) => setPick({ ...pick, side })} />
      <FilterRow label="Order" value={pick.sort} options={SORTS} onChange={(sort) => setPick({ ...pick, sort })} />
    </FiltersWindow>
  )
}

export function Choose({ search, onSearch, courses, progress, settings, phone }: { search: OpeningSearch; onSearch: (s: OpeningSearch) => void; courses: Record<string, Course>; progress: OpeningProgress | undefined; settings: Settings; phone: boolean }) {
  const begun = OPENINGS.flatMap((opening) => {
    const course = courses[opening.id]
    const state = course && courseState(progress, course)
    return state?.begun ? [{ opening, state }] : []
  })
  // Those you're part way through: with none of them left, there's nothing to narrow to.
  const going = begun.filter((b) => b.state.known < b.state.total)
  const asked = { ...search, studying: search.studying && going.length > 0 }
  const found = searchOpenings(asked, courses, asked.studying ? going.map((b) => b.opening) : OPENINGS)
  const [filtering, setFiltering] = useState(false)
  const hello = going.length ? 'Back for more? Pick up where you left off.' : 'Pick an opening. I’ll play the other side.'
  return (
    <main className={`${phone ? 'phone-home' : 'home'} op-page`}>
      {phone ? (
        <div className="phone-welcome">
          <div className="phone-welcome-text">
            <h1>{hello}</h1>
          </div>
          <span className="phone-welcome-face">
            <CoachFace happy={false} moodKey={hello} />
          </span>
        </div>
      ) : (
        <header className="home-top">
          <div className="home-coach">
            <span className="home-coach-face">
              <CoachFace happy={false} moodKey={hello} />
            </span>
            <div className="home-welcome">
              <h1>{hello}</h1>
            </div>
          </div>
        </header>
      )}
      <div className="op-find">
        <SearchBar value={search.find} placeholder="Search openings" filtered={chosen(asked).length > 0} onChange={(find) => onSearch({ ...search, find })} onFilters={() => setFiltering(true)} />
        <FiltersOn on={chosen(asked)} onRemove={(key) => onSearch({ ...search, [key]: ALL_OPENINGS[key] })} onClear={() => onSearch({ ...ALL_OPENINGS, find: search.find })} />
      </div>
      {filtering && <Filters search={asked} begun={going.length > 0} onApply={onSearch} onClose={() => setFiltering(false)} />}
      {!found.length && <p className="op-none">No openings like that yet.</p>}
      <div className="op-cards">
        {found.map((o, i) => (
          <div key={o.id} className="op-cell">
            {/* A to Z: a letter over the first of its openings, in the room between the rows. */}
            {search.sort === 'name' && <h2 className="op-letter">{o.name[0] !== found[i - 1]?.name[0] && o.name[0]}</h2>}
            <Card opening={o} begun={begun.find((b) => b.opening === o)} settings={settings} />
          </div>
        ))}
      </div>
      {phone && (
        <Link to="/board" className="home-card op-board">
          <NavItemIcon item={KNIGHT} />
          <strong>Analysis board</strong>
          <NavIcon name="next" />
        </Link>
      )}
    </main>
  )
}
