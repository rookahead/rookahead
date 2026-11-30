import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Segmented } from '../../components/controls'
import { relativeDate } from '../../components/LoadGameDialog'
import { MoveList } from '../../components/MoveList'
import { NavIcon, PencilIcon, SolidIcon } from '../../components/NavIcons'
import { ScrollArea } from '../../components/ScrollArea'
import type { Color } from '../../lib/evaluation'
import { gamesHere, gamesOf, SOURCE_LABEL, type GameSource, type ImportSite, type MyGame } from '../../lib/myGames'
import { gameFromFen, gameFromPgn, readFen, readPgn, type NewGame } from '../../lib/newGames'
import type { OpeningBook } from '../../lib/openings'
import type { Settings } from '../../lib/settings'
import { readSetup, START, type Setup } from '../../lib/setup'
import { addMove, createTree, ROOT_ID, stepFrom, type GameTree } from '../../lib/tree'
import { RoomBoard, RoomSteps, useRoomKeys } from '../bootcamp/parts'
import { AddPanel } from './AddPanel'
import { SetUp } from './SetUp'

export type AddView = 'ways' | 'moves' | 'setup' | 'yours' | 'paste'
/** `direct`: opened by its own button, so Back goes to the board rather than the ways to add a game. */
export interface Adding {
  view: AddView
  direct?: boolean
}

/** Making moves or setting up: the board is this page's own, not the one behind it. */
export const ownBoard = (a: Adding | null) => a?.view === 'moves' || a?.view === 'setup'

const icon = (d: string) => (
  <svg viewBox="0 0 24 24" aria-hidden>
    <path fillRule="evenodd" d={d} />
  </svg>
)
const WAYS: { to: Exclude<AddView, 'ways'>; label: string; picture: ReactNode }[] = [
  { to: 'moves', label: 'Make moves', picture: icon('M12 2.6a4.2 4.2 0 0 1 2.7 7.4H16.4v2.1H14.6c.2 2.7 1.2 4.4 3.3 5.8V21.4H6.1V17.9c2.1-1.4 3.1-3.1 3.3-5.8H7.6V10H9.3A4.2 4.2 0 0 1 12 2.6Z') },
  { to: 'setup', label: 'Set up position', picture: <PencilIcon /> },
  { to: 'yours', label: 'Your games', picture: icon('M12 2a10 10 0 1 0 0 20a10 10 0 0 0 0-20ZM10.9 6.2H13.1V11.5L16.7 13.6L15.6 15.5L10.9 12.8Z') },
  { to: 'paste', label: 'PGN or FEN', picture: icon('M5 2H14.2L19.5 7.3V22H5ZM8.2 11V13H16.3V11ZM8.2 15.5V17.5H16.3V15.5Z') },
]

const fromFen = (fen: string) => readSetup(fen) ?? readSetup(`${START} w KQkq -`)!

interface Props<Id> {
  adding: Adding
  onAdding: (to: Adding | null) => void
  settings: Settings
  book: OpeningBook | null
  active: boolean
  /** The board behind it: its position is where setting one up starts, and Flip turns it. */
  fen: string
  orientation: Color
  onFlip: () => void
  /** Nobody else is on this board: a game opens as it's added, and a position can be played on against Cassie. */
  solo?: boolean
  /** Adds them to the list, giving back the first's id, or says why not. */
  onAdd: (games: NewGame[]) => { first: Id } | { problem: string }
  /** Done adding: the first of what was added. */
  onAdded: (first: Id) => void
}

/**
 * Adding games to a list, beside the board: the ways to, and each way's page. Making moves and setting up a position
 * bring a board of their own (see ownBoard), which only you see. What's been started is kept until it's closed.
 */
export function AddGame<Id>({ adding, onAdding, settings, book, active, fen, orientation, onFlip, solo = false, onAdd, onAdded }: Props<Id>) {
  const { view, direct } = adding
  const [made, setMade] = useState<{ tree: GameTree; at: string }>(() => ({ tree: createTree(), at: ROOT_ID }))
  // From the position on the board behind it, as setting up begins.
  const [setup, setSetup] = useState<Setup | null>(() => (view === 'setup' ? fromFen(fen) : null))
  const [pasted, setPasted] = useState<Pasted<Id>>({ pgn: '', fen: '', count: 0, first: null })
  // Its own board's side.
  const [side, setSide] = useState(orientation)
  const [error, setError] = useState<string | null>(null)
  const go = (to: Adding | null) => {
    setError(null)
    if (to?.view === 'setup') setSetup((was) => was ?? fromFen(fen))
    onAdding(to)
  }
  const back = () => go(direct || view === 'ways' ? null : { view: 'ways' })
  /** Adds them: the first's id, or null with the reason shown. */
  const add = (games: () => NewGame[]): { first: Id } | null => {
    try {
      const result = onAdd(games())
      setError('problem' in result ? result.problem : null)
      return 'problem' in result ? null : result
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Couldn’t add that.')
      return null
    }
  }
  const addAndClose = (games: () => NewGame[]) => {
    const result = add(games)
    if (result) onAdded(result.first)
  }
  const flipSide = () => setSide((s) => (s === 'white' ? 'black' : 'white'))
  const flip = (onClick: () => void) => (
    <button className="icon-btn rp-round" onClick={onClick} aria-label="Flip board" title="Flip board (F)">
      <SolidIcon name="flip" />
    </button>
  )
  const problem = error && (
    <p className="form-error" role="alert">
      {error}
    </p>
  )

  if (view === 'moves') return <MakeMoves {...{ settings, active, solo, error: problem, made }} orientation={side} onMade={setMade} onFlip={flipSide} flip={flip(flipSide)} onBack={back} onDone={() => addAndClose(() => [{ kind: 'Game', tree: made.tree, orientation: side }])} />
  if (view === 'setup')
    return (
      <SetUp
        active={active}
        settings={settings}
        book={book}
        title="Set up position"
        label={solo ? 'Analyse' : 'Add position'}
        error={error}
        cassie={solo}
        value={setup ?? fromFen(fen)}
        onChange={setSetup}
        orientation={side}
        onFlip={flipSide}
        onBack={back}
        onDone={(done, name) => addAndClose(() => [{ ...gameFromFen(done, name), orientation: side }])}
      />
    )
  if (view === 'yours')
    return (
      <AddPanel title="Your games" onBack={back} foot={flip(onFlip)}>
        <YourGames
          settings={settings}
          solo={solo}
          onPick={(g, watching) => {
            const result = add(() => [{ ...gameFromPgn(g.pgn), orientation: g.color, watching }])
            if (result && solo) onAdded(result.first)
            return Boolean(result)
          }}
        />
        {problem}
      </AddPanel>
    )
  if (view === 'paste')
    return (
      <Paste
        {...pasted}
        error={problem}
        foot={flip(onFlip)}
        onBack={back}
        onText={(text) => {
          setPasted({ ...pasted, ...text })
          setError(null)
        }}
        onAdd={() => {
          const games = () => [...(pasted.pgn.trim() ? [readPgn(pasted.pgn, [settings.chesscomUser, settings.lichessUser])] : []), ...(pasted.fen.trim() ? [readFen(pasted.fen)] : [])]
          let added = 0
          const result = add(() => {
            const all = games()
            added = all.length
            return all
          })
          if (result) setPasted({ pgn: '', fen: '', count: pasted.count + added, first: pasted.first ?? result.first })
        }}
        onDone={() => pasted.first !== null && onAdded(pasted.first)}
      />
    )
  return (
    <AddPanel title="Add game" onBack={back} foot={flip(onFlip)}>
      <section className="an-card">
        <div className="ag-list">
          {WAYS.map(({ to, label, picture }) => (
            <button key={to} className="ag-item" onClick={() => go({ view: to })}>
              {picture}
              {label}
              <NavIcon name="next" />
            </button>
          ))}
        </div>
      </section>
    </AddPanel>
  )
}

interface Pasted<Id> {
  pgn: string
  fen: string
  /** How many have been added here, and the first of them. */
  count: number
  first: Id | null
}

interface PasteProps extends Omit<Pasted<unknown>, 'first'> {
  error: ReactNode
  foot: ReactNode
  onBack: () => void
  onText: (text: { pgn: string } | { fen: string }) => void
  onAdd: () => void
  onDone: () => void
}

/**
 * A PGN or a FEN, one at a time. Once one's added the boxes are empty again and Add has become how many there are,
 * Add another and Done; something in a box makes it Add again.
 */
function Paste({ pgn, fen, count, error, foot, onBack, onText, onAdd, onDone }: PasteProps) {
  const box = useRef<HTMLTextAreaElement>(null)
  const filled = Boolean(pgn.trim() || fen.trim())
  const done = count > 0 && !filled
  return (
    <AddPanel
      title="PGN or FEN"
      onBack={onBack}
      foot={foot}
      action={
        <div className={`ag-adds ${done ? 'done' : ''}`}>
          <span className="ag-count" role="status">
            {count > 0 && `${count} ${count === 1 ? 'game' : 'games'} added`}
          </span>
          <span className="ag-again" inert={!done}>
            <button className="rv-go quiet" onClick={() => box.current?.focus()}>
              Add another
            </button>
          </span>
          {/* One button, so it turns from one into the other. The second click of a double click isn't for what it's become. */}
          <button className="rv-go" disabled={!done && !filled} onClick={(e) => e.detail < 2 && (done ? onDone() : onAdd())}>
            {done ? 'Done' : 'Add'}
            {!done && <NavIcon name="next" />}
          </button>
        </div>
      }
    >
      <section className="an-card">
        <div className="ag-pad">
          <div>
            <label className="ag-label" htmlFor="add-pgn">
              PGN
            </label>
            <textarea id="add-pgn" ref={box} className="input ag-text" value={pgn} onChange={(e) => onText({ pgn: e.target.value })} spellCheck={false} autoFocus />
          </div>
          <div>
            <label className="ag-label" htmlFor="add-fen">
              FEN
            </label>
            <input id="add-fen" className="input mono" value={fen} onChange={(e) => onText({ fen: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && filled && onAdd()} spellCheck={false} autoComplete="off" />
          </div>
        </div>
      </section>
      {error}
    </AddPanel>
  )
}

interface MakeMovesProps {
  settings: Settings
  active: boolean
  solo: boolean
  error: ReactNode
  made: { tree: GameTree; at: string }
  onMade: (made: { tree: GameTree; at: string }) => void
  orientation: Color
  onFlip: () => void
  flip: ReactNode
  onBack: () => void
  onDone: () => void
}

/** A game made by playing its moves. */
function MakeMoves({ settings, active, solo, error, made, onMade, orientation, onFlip, flip, onBack, onDone }: MakeMovesProps) {
  const { tree, at } = made
  const node = tree.nodes[at]
  const step = (to: Parameters<typeof stepFrom>[2]) => onMade({ tree, at: stepFrom(tree, at, to) })
  useRoomKeys(active, onFlip, step)
  return (
    <>
      <RoomBoard
        settings={settings}
        tree={tree}
        node={node}
        orientation={orientation}
        onMove={(move) => {
          const next = addMove(tree, at, move)
          if (next) onMade({ tree: next.tree, at: next.nodeId })
        }}
      />
      <AddPanel
        title="Make moves"
        onBack={onBack}
        foot={
          <>
            {flip}
            <RoomSteps back={Boolean(node.parentId)} more={node.children.length > 0} step={step} />
          </>
        }
        action={
          <button className="rv-go" disabled={!tree.nodes[ROOT_ID].children.length} onClick={onDone}>
            Add game
            <NavIcon name="next" />
          </button>
        }
      >
        <section className="an-card an-moves ag-moves">
          <MoveList tree={tree} currentId={at} onSelect={(id) => onMade({ tree, at: id })} emptyText="Play the moves on the board." />
        </section>
        {error}
        {!solo && <p className="ag-note ag-under">Only you see this board. Everyone else stays on theirs.</p>}
      </AddPanel>
    </>
  )
}

const SITES: GameSource[] = ['rookahead', 'chesscom', 'lichess']
const NOTHING: Record<ImportSite, string> = { chesscom: 'No standard games in the last few months.', lichess: 'No standard games yet.' }
/** Looked up this visit. Never saved as your own username: it can be a student's. */
const lookedUp: Partial<Record<ImportSite, string>> = {}

interface Search {
  user: string
  /** Null while it's being looked up. */
  games: MyGame[] | null
  error?: string
}

interface YourGamesProps {
  settings: Settings
  solo: boolean
  /** Adds it; whether it could be. */
  onPick: (game: MyGame, watching: boolean) => boolean
}

/** Games played here, or any player's from Chess.com or Lichess. */
function YourGames({ settings, solo, onPick }: YourGamesProps) {
  const own: Record<ImportSite, string> = { chesscom: settings.chesscomUser, lichess: settings.lichessUser }
  const [site, setSite] = useState<GameSource>('rookahead')
  const [names, setNames] = useState<Record<ImportSite, string>>({ chesscom: lookedUp.chesscom ?? own.chesscom, lichess: lookedUp.lichess ?? own.lichess })
  const [searches, setSearches] = useState<Partial<Record<ImportSite, Search>>>({})
  const [added, setAdded] = useState<ReadonlySet<string>>(() => new Set())
  const here = useMemo(() => gamesHere(), [])
  // A slow answer never replaces a later search's.
  const latest = useRef<Partial<Record<ImportSite, number>>>({})
  const gone = useRef(false)
  useEffect(() => {
    gone.current = false
    return () => {
      gone.current = true
    }
  }, [])

  const find = async (on: ImportSite, name: string) => {
    const user = name.trim()
    if (!user) return
    const n = (latest.current[on] ?? 0) + 1
    latest.current[on] = n
    const show = (search: Search) => !gone.current && latest.current[on] === n && setSearches((s) => ({ ...s, [on]: search }))
    show({ user, games: null })
    try {
      const games = await gamesOf(on, user)
      lookedUp[on] = user
      show({ user, games })
    } catch (err) {
      show({ user, games: [], error: err instanceof Error ? err.message : `Could not reach ${SOURCE_LABEL[on]}.` })
    }
  }
  const choose = (to: GameSource) => {
    setSite(to)
    if (to !== 'rookahead' && !searches[to]) void find(to, names[to])
  }

  const search: Search | undefined = site === 'rookahead' ? { user: '', games: here } : searches[site]
  const says = !search
    ? 'Type a username to find their games.'
    : !search.games
      ? 'Loading…'
      : (search.error ?? (search.games.length ? null : site === 'rookahead' ? 'You haven’t played Cassie yet.' : NOTHING[site]))
  const pick = (g: MyGame) => {
    const mine = site === 'rookahead' || !own[site] || own[site].trim().toLowerCase() === search?.user.toLowerCase()
    if (onPick(g, !mine)) setAdded((a) => new Set(a).add(`${site} ${g.key}`))
  }
  return (
    <>
      <section className="an-card ag-sites">
        <div className="ag-pad">
          <Segmented label="Where they were played" value={site} options={SITES.map((s): [GameSource, string] => [s, SOURCE_LABEL[s]])} onChange={choose} />
          {site === 'rookahead' ? (
            <p className="ag-note ag-row-in">Your games against Cassie. Online games are under Lichess.</p>
          ) : (
            <form
              className="ag-row-in"
              onSubmit={(e: FormEvent) => {
                e.preventDefault()
                void find(site, names[site])
              }}
            >
              <input
                key={site}
                className="input"
                placeholder={`${SOURCE_LABEL[site]} username`}
                aria-label={`${SOURCE_LABEL[site]} username`}
                value={names[site]}
                onChange={(e) => setNames({ ...names, [site]: e.target.value })}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
              />
              <button className="ag-find" disabled={!names[site].trim()}>
                Get games
              </button>
            </form>
          )}
        </div>
      </section>
      <section className="an-card ag-fill" aria-busy={search?.games === null}>
        {says ? (
          <p className="ag-note ag-says" role="status">
            {says}
          </p>
        ) : (
          <ScrollArea key={`${site} ${search!.user}`} label="Games found">
            <div className="ag-list">
              {search!.games!.map((g) => {
                const them = g.color === 'white' ? g.black : g.white
                const done = !solo && added.has(`${site} ${g.key}`)
                return (
                  <button key={g.key} className="game-row" disabled={done} onClick={() => pick(g)}>
                    <span className={`outcome ${g.result}`}>{g.result === 'win' ? 'W' : g.result === 'loss' ? 'L' : 'D'}</span>
                    <span className="game-players">
                      <span className="game-opponent">
                        <span className={`dot ${g.color === 'white' ? 'black' : 'white'}`} />
                        {them.name} {them.rating != null && <span className="muted">({them.rating})</span>}
                      </span>
                      <span className="game-sub muted">{g.opening ?? `${g.moves} ${g.moves === 1 ? 'move' : 'moves'}`}</span>
                    </span>
                    {done ? (
                      <span className="ag-added">Added</span>
                    ) : (
                      <span className="game-meta">
                        <span>{g.time}</span>
                        <span className="muted">{relativeDate(g.endedAt / 1000)}</span>
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </ScrollArea>
        )}
      </section>
    </>
  )
}
