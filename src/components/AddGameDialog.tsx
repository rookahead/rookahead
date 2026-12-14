import { useEffect, useMemo, useState } from 'react'
import { useMoveSounds } from '../hooks/useMoveSounds'
import { buildAdded, CLOCKS, clockIn, clockName, dayIn, dayValue, nameIn, playedOn, ratingIn, resultFor, saveAdded, winnerOf, type AddedGame, type Details, type Result } from '../lib/addedGames'
import type { Color } from '../lib/evaluation'
import type { MyGame } from '../lib/myGames'
import { loadOpeningBook, openingOf } from '../lib/openings'
import type { Settings } from '../lib/settings'
import { addMove, createTree, deleteNode, guessSide, mainline, ROOT_ID, stepFrom, treeFromPgn, type GameTree, type PgnHeaders } from '../lib/tree'
import { Board } from './Board'
import { HoldButton } from './HoldButton'
import { NavIcon, SolidIcon } from './NavIcons'
import { PillTabs } from './PillTabs'
import { WindowDialog } from './WindowDialog'

type Way = 'moves' | 'pgn'
interface Made {
  tree: GameTree
  at: string
  side: Color
}

const nothing = () => ({ way: 'moves' as Way, made: { tree: createTree(), at: ROOT_ID, side: 'white' } as Made, pgn: '' })
// What's been started, kept until it's saved: a window is easy to close by accident, and moves are slow to make again.
let draft = nothing()

interface Props {
  settings: Settings
  /** Your Rookahead name: a pasted game with it in is seen from that side. */
  username?: string | null
  /** Your games, so one isn't added twice. */
  games: MyGame[]
  /** The one being changed: only its details. */
  edit?: AddedGame
  onSaved: (game: AddedGame, review: boolean) => void
  onClose: () => void
}

/** Adding a game to My games: its moves, made on a board or pasted as a PGN, then who, when and how it went. */
export function AddGameDialog({ settings, username, games, edit, onSaved, onClose }: Props) {
  const [way, setWay] = useState(draft.way)
  const [made, setMade] = useState(draft.made)
  const [pgn, setPgn] = useState(draft.pgn)
  const [error, setError] = useState<string | null>(null)
  // The game whose details are being asked, and what you've said about it: the rest is read off the game.
  const [game, setGame] = useState<{ tree: GameTree; headers: PgnHeaders; side: Color | null; from: string } | null>(() => {
    if (!edit) return null
    const { tree, headers } = treeFromPgn(edit.pgn)
    return { tree, headers, side: edit.color, from: 'edit' }
  })
  const [said, setSaid] = useState<Partial<Details>>(() => (edit ? { opponent: edit.opponent, rating: edit.rating ? String(edit.rating) : '', result: edit.result, day: dayValue(edit.playedAt) } : {}))
  const [onDetails, setOnDetails] = useState(Boolean(edit))

  useEffect(() => {
    if (!edit) draft = { way, made, pgn }
  }, [edit, way, made, pgn])
  // The opening's name is looked up as it's saved: the book is here by then.
  useEffect(() => void loadOpeningBook().catch(() => {}), [])

  const go = () => {
    setError(null)
    try {
      const next = way === 'moves' ? { tree: made.tree, headers: {}, side: made.side } : { ...treeFromPgn(pgn), side: guessSide(pgn, [settings.chesscomUser, settings.lichessUser, username ?? undefined]) }
      if (mainline(next.tree).length < 2) throw new Error('That PGN has no moves in it.')
      const from = way === 'moves' ? 'moves' : pgn
      // Another game: what you said was about the one before.
      if (game && game.from !== from) setSaid({})
      setGame({ tree: next.tree, headers: next.headers, side: next.side, from })
      setOnDetails(true)
    } catch (err) {
      setError(err instanceof Error ? err.message.replace(/^Invalid PGN: /, 'Couldn’t read that PGN: ') : 'Couldn’t read that PGN.')
    }
  }
  const choose = (to: Way) => {
    setWay(to)
    setError(null)
  }

  const save = async (details: Details, review: boolean) => {
    if (!game) return
    const opening = await loadOpeningBook().then(
      (book) => openingOf(book, mainline(game.tree))?.name,
      () => undefined,
    )
    const next = buildAdded(game.tree, game.headers, details, opening, edit)
    // The same game: one link, or the same moves against the same player that day.
    const had = games.some((g) => g.id !== next.id && g.key === next.key && (!g.key.startsWith('pgn:') || (g.source === 'added' && dayValue(g.endedAt) === details.day && g[g.color === 'white' ? 'black' : 'white'].name === next.opponent)))
    const problem = had && !edit ? 'That game is in My games already.' : saveAdded(next)
    if (problem) return setError(problem)
    if (!edit) draft = nothing()
    onSaved(next, review)
  }

  return (
    <WindowDialog title={edit ? 'Edit details' : 'Add game'} className="add-game-dialog" onBack={edit ? undefined : onDetails ? () => (setOnDetails(false), setError(null)) : null} onClose={onClose}>
      {onDetails && game ? (
        <DetailsForm game={game} said={said} onSaid={(patch) => (setSaid((s) => ({ ...s, ...patch })), setError(null))} error={error} edit={Boolean(edit)} onSave={save} />
      ) : (
        <div className="add-game">
          <PillTabs
            large
            label="How to add it"
            value={way}
            options={[
              ['moves', 'Make moves'],
              ['pgn', 'Paste PGN'],
            ]}
            onChange={choose}
          />
          {way === 'moves' ? (
            <MakeMoves settings={settings} made={made} onMade={setMade} />
          ) : (
            <textarea className="input add-game-pgn" aria-label="PGN" value={pgn} onChange={(e) => (setPgn(e.target.value), setError(null))} spellCheck={false} autoFocus />
          )}
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button className="btn accent-btn" disabled={way === 'moves' ? !made.tree.nodes[ROOT_ID].children.length : !pgn.trim()} onClick={go}>
            Continue
          </button>
        </div>
      )}
    </WindowDialog>
  )
}

/** A board to make the moves on, its buttons under it. */
function MakeMoves({ settings, made, onMade }: { settings: Settings; made: Made; onMade: (made: Made) => void }) {
  const { tree, at, side } = made
  const node = tree.nodes[at]
  const step = (to: Parameters<typeof stepFrom>[2]) => onMade({ ...made, at: stepFrom(tree, at, to) })
  const flip = () => onMade({ ...made, side: side === 'white' ? 'black' : 'white' })
  useMoveSounds(tree, node, settings.soundVolume, false)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select') || e.metaKey || e.ctrlKey || e.altKey) return
      const to = ({ ArrowLeft: 'prev', ArrowRight: 'next', ArrowUp: 'first', Home: 'first', ArrowDown: 'last', End: 'last' } as const)[e.key]
      if (to) step(to)
      else if (e.key === 'f') flip()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  const button = (to: Parameters<typeof stepFrom>[2], label: string, off: boolean) => (
    <HoldButton className="btn line-btn round" onStep={() => step(to)} disabled={off} aria-label={label} title={label}>
      <NavIcon name={to} />
    </HoldButton>
  )
  return (
    <>
      <div className="add-game-board">
        <Board
          fen={node.fen}
          orientation={side}
          lastMove={node.from && node.to ? [node.from, node.to] : undefined}
          shapes={[]}
          theme={settings.boardTheme}
          coordinates={settings.coordinates}
          onMove={(move) => {
            // A move made over another replaces it: the game kept is one line.
            const had = node.children.map((id) => tree.nodes[id])
            const same = had.find((n) => n.from === move.from && n.to === move.to && (!move.promotion || n.uci?.[4] === move.promotion))
            const base = same ? tree : had.reduce((t, n) => deleteNode(t, n.id), tree)
            const next = addMove(base, at, move)
            if (next) onMade({ ...made, tree: next.tree, at: next.nodeId })
          }}
        />
      </div>
      <nav className="add-game-steps" aria-label="Moves">
        {button('first', 'First move', !node.parentId)}
        {button('prev', 'Previous move', !node.parentId)}
        {button('next', 'Next move', !node.children.length)}
        {button('last', 'Last move', !node.children.length)}
        <button className="btn line-btn round" onClick={flip} aria-label="Flip board" title="Flip board (F)">
          <SolidIcon name="flip" />
        </button>
      </nav>
    </>
  )
}

interface DetailsProps {
  game: { tree: GameTree; headers: PgnHeaders; side: Color | null }
  said: Partial<Details>
  onSaid: (patch: Partial<Details>) => void
  error: string | null
  edit: boolean
  onSave: (details: Details, review: boolean) => Promise<void>
}

/** Who you played, how it went and when. What the game says is filled in, and follows your side until you say otherwise. */
function DetailsForm({ game: { tree, headers, side }, said, onSaid, error, edit, onSave }: DetailsProps) {
  const [saving, setSaving] = useState(false)
  const read = useMemo(() => ({ winner: winnerOf(headers, tree), day: dayIn(headers), clock: clockIn(headers) }), [headers, tree])
  const color = said.color ?? side
  const them: Color | null = color && (color === 'white' ? 'black' : 'white')
  const opponent = said.opponent ?? (them ? nameIn(headers, them) : '')
  const rating = said.rating ?? (them ? ratingIn(headers, them) : '')
  const result = said.result ?? (read.winner && color ? resultFor(read.winner, color) : null)
  const day = said.day ?? read.day
  const clock = said.clock ?? read.clock
  const ready = color && opponent.trim() && result && playedOn(day) !== null ? { color, opponent, rating, result, day, clock } : null
  const listed = clock === '-' || CLOCKS.some((g) => (g.clocks as readonly string[]).includes(clock))
  const save = (review: boolean) => {
    if (!ready || saving) return
    setSaving(true)
    void onSave(ready, review).finally(() => setSaving(false))
  }
  return (
    <form
      className="add-game"
      onSubmit={(e) => {
        e.preventDefault()
        save(!edit)
      }}
    >
      <div className="add-game-field">
        <span aria-hidden>You played</span>
        <PillTabs
          large
          label="You played"
          value={color as Color}
          options={[
            ['white', 'White'],
            ['black', 'Black'],
          ]}
          onChange={(c) => onSaid({ color: c })}
        />
      </div>
      <div className="add-game-pair who">
        <label className="add-game-field">
          <span>Opponent</span>
          <input className="input" value={opponent} onChange={(e) => onSaid({ opponent: e.target.value })} maxLength={40} spellCheck={false} autoComplete="off" />
        </label>
        <label className="add-game-field">
          <span>Rating</span>
          <input className="input" value={rating} onChange={(e) => onSaid({ rating: e.target.value.replace(/\D/g, '').slice(0, 4) })} inputMode="numeric" autoComplete="off" />
        </label>
      </div>
      <div className="add-game-field">
        <span aria-hidden>Result</span>
        <PillTabs
          large
          label="Result"
          value={result as Result}
          options={[
            ['win', 'Won'],
            ['draw', 'Drew'],
            ['loss', 'Lost'],
          ]}
          onChange={(r) => onSaid({ result: r })}
        />
      </div>
      <div className="add-game-pair when">
        <label className="add-game-field">
          <span>Date</span>
          <input className="input" type="date" value={day} max={dayValue(Date.now())} onChange={(e) => onSaid({ day: e.target.value })} />
        </label>
        <label className="add-game-field">
          <span>Time</span>
          <span className="add-game-select">
            <select className="input" value={clock} onChange={(e) => onSaid({ clock: e.target.value })}>
              <option value="-">No clock</option>
              {!listed && <option value={clock}>{clockName(clock)}</option>}
              {CLOCKS.map(({ group, clocks }) => (
                <optgroup key={group} label={group}>
                  {clocks.map((c) => (
                    <option key={c} value={c}>
                      {clockName(c)}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <svg viewBox="0 0 24 24" aria-hidden>
              <path d="m6 9 6 6 6-6" />
            </svg>
          </span>
        </label>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className={`add-game-foot ${edit ? 'one' : ''}`}>
        {!edit && (
          <button type="button" className="btn line-btn" disabled={!ready || saving} onClick={() => save(false)}>
            Save
          </button>
        )}
        <button className="btn accent-btn" disabled={!ready || saving}>
          {edit ? 'Save' : 'Save and review'}
        </button>
      </div>
    </form>
  )
}
