// The openings to choose from, and, once you've started one, where you are in it.
import { Chess } from 'chess.js'
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { boardColors, lastMoveTint } from '../../components/Board'
import { CoachFace } from '../../components/CoachFace'
import { Link } from '../../components/Link'
import { MiniBoard } from '../../components/MiniBoard'
import { NavIcon } from '../../components/NavIcons'
import { SEARCH } from '../../components/PeopleIcons'
import { PeriodMenu } from '../../components/PeriodMenu'
import { PieceIcon } from '../../components/PieceIcon'
import { PillTabs } from '../../components/PillTabs'
import { NavItemIcon } from '../../components/Sidebar'
import { useBoardPrefs } from '../../lib/boardPrefs'
import { courseState, linesOf, OPENINGS, searchOpenings, type Course, type Opening, type OpeningProgress, type OpeningSearch, type OpeningSort } from '../../lib/courses'
import { KNIGHT } from '../../lib/nav'
import type { Settings } from '../../lib/settings'
import { ChapterBar, sideName } from './parts'

const ROLE = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' } as const
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** The middle of the board after `n` of the opening's moves, from your side, the last one lit: it goes to the card's edges. */
function Thumb({ opening, n, settings }: { opening: Opening; n: number; settings: Settings }) {
  const { palette, lastMoveColor, lastMoveCustom, lastMoveStrength } = useBoardPrefs()
  const colors = boardColors(settings.boardTheme, palette)
  const { chess, last } = useMemo(() => {
    const chess = new Chess()
    let last: string[] = []
    for (const san of opening.moves.split(' ').slice(0, n)) {
      const m = chess.move(san)
      last = [m.from, m.to]
    }
    return { chess, last }
  }, [opening, n])
  const files = [...opening.files]
  const ranks = opening.side === 'white' ? [6, 5, 4, 3] : [3, 4, 5, 6]
  const style = { '--n': files.length, '--sq-light': colors.light, '--sq-dark': colors.dark, '--last-move': lastMoveTint(lastMoveColor, colors, lastMoveCustom, lastMoveStrength) } as CSSProperties
  return (
    <span className={`op-crop ${files.length > 4 ? 'five' : ''}`} style={style} role="img" aria-label={`The ${opening.name} on the board`}>
      {ranks.flatMap((rank) =>
        files.map((file) => {
          const square = `${file}${rank}`
          const piece = chess.get(square as never)
          return (
            <i key={square} className={`${(file.charCodeAt(0) + rank) % 2 ? 'light' : 'dark'} ${last.includes(square) ? 'lit' : ''}`}>
              {piece && <PieceIcon role={ROLE[piece.type]} color={piece.color === 'w' ? 'white' : 'black'} />}
            </i>
          )
        }),
      )}
    </span>
  )
}

/** An opening's card. Pointed at, its thumbnail plays the opening from the start, once, and stays on it. */
function Card({ opening, known, settings }: { opening: Opening; known: number | null; settings: Settings }) {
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
      <strong>{opening.name}</strong>
      <small>{opening.about}</small>
      <span className="op-foot">
        <b className={`op-side ${opening.side}`}>{sideName(opening.side)}</b>
        {/* How far you are is on its Carry on card, until you know it all. */}
        <b>{!opening.lines ? 'Soon' : known === opening.lines ? `${known}/${known} lines` : opening.rating?.join('–')}</b>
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
    <Link to={`/openings/${opening.id}`} className="home-card op-tile" {...pointing}>
      {inside}
    </Link>
  ) : (
    <div className="home-card op-tile soon" {...pointing}>
      {inside}
    </div>
  )
}

const SORTS: [OpeningSort, string][] = [
  ['ours', 'Suggested'],
  ['name', 'A to Z'],
  ['low', 'Lowest rating'],
  ['high', 'Highest rating'],
]
const SIDES = [
  ['both', 'All'],
  ['white', 'White'],
  ['black', 'Black'],
] as const

export function Choose({ search, onSearch, courses, progress, settings, phone }: { search: OpeningSearch; onSearch: (s: OpeningSearch) => void; courses: Record<string, Course>; progress: OpeningProgress | undefined; settings: Settings; phone: boolean }) {
  const begun = OPENINGS.flatMap((opening) => {
    const course = courses[opening.id]
    const state = course && courseState(progress, course)
    return state?.begun ? [{ opening, course, state }] : []
  })
  // One you know from end to end has nothing to go on with: its card says so.
  const going = begun.filter((b) => b.state.known < b.state.total)
  const found = searchOpenings(search, courses)
  const looking = Boolean(search.find.trim()) || search.side !== 'both'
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
      <div className="op-bar">
        <label className="people-search">
          {SEARCH}
          <input type="search" value={search.find} onChange={(e) => onSearch({ ...search, find: e.target.value })} placeholder="Search openings" aria-label="Search openings" spellCheck={false} autoCapitalize="off" autoComplete="off" enterKeyHint="search" />
        </label>
        <PillTabs label="Your side" value={search.side} large options={[...SIDES]} onChange={(side) => onSearch({ ...search, side })} />
        <PeriodMenu label="Sort" value={search.sort} options={SORTS} onChange={(sort) => onSearch({ ...search, sort })} />
      </div>
      {/* Looking for one, they're out of the way. */}
      {!looking && going.map((b) => <GoOn key={b.opening.id} {...b} progress={progress} settings={settings} />)}
      {!found.length && <p className="op-none">No openings like that yet.</p>}
      <div className="op-cards">
        {found.map((o) => (
          <Card key={o.id} opening={o} known={begun.find((b) => b.opening === o)?.state.known ?? null} settings={settings} />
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

/** Where you are in an opening you've started: the line that's next, and the way to it. */
function GoOn({ opening, course, state, progress, settings }: { opening: Opening; course: Course; state: ReturnType<typeof courseState>; progress: OpeningProgress | undefined; settings: Settings }) {
  const line = linesOf(opening, course).find((l) => l.id === state.next)!
  const { fen, last } = useMemo(() => {
    const chess = new Chess()
    // Two moves into the line: past what all of them share.
    let last: [string, string] | undefined
    for (const san of line.all.slice(0, opening.moves.split(' ').length + 3)) {
      const m = chess.move(san)
      last = [m.from, m.to]
    }
    return { fen: chess.fen(), last }
  }, [line, opening])
  return (
    <section className="home-card op-on">
      <MiniBoard fen={fen} orientation={opening.side} theme={settings.boardTheme} lastMove={last} label={line.name} />
      <div className="op-on-words">
        <small>{opening.name}</small>
        <h2>{line.name}</h2>
        <ChapterBar course={course} progress={progress} />
        <p>
          <b>
            {state.known}/{state.total}
          </b>{' '}
          lines known
        </p>
      </div>
      <Link to={`/openings/${opening.id}/${line.id}`} className="op-start">
        Carry on
      </Link>
    </section>
  )
}
