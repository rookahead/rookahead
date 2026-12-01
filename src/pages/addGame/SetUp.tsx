import { Chessground } from '@lichess-org/chessground'
import type { Api } from '@lichess-org/chessground/api'
import { dragNewPiece } from '@lichess-org/chessground/drag'
import type { Key, Piece, Role } from '@lichess-org/chessground/types'
import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { boardColors, boardImage } from '../../components/Board'
import { EvalBar } from '../../components/EvalBar'
import { NavIcon, SolidIcon } from '../../components/NavIcons'
import { PieceIcon } from '../../components/PieceIcon'
import { PillTabs } from '../../components/PillTabs'
import { PlayerBar } from '../../components/PlayerBar'
import { ScrollArea } from '../../components/ScrollArea'
import { across } from '../../lib/across'
import { useBoardPrefs } from '../../lib/boardPrefs'
import type { Color } from '../../lib/evaluation'
import { searchOpenings, type OpeningBook } from '../../lib/openings'
import { canPlayOut, playItOut } from '../../lib/practice'
import { freshBounds } from '../../lib/freshBounds'
import type { Settings } from '../../lib/settings'
import { canCastle, CASTLES, EMPTY, enPassants, problem, readSetup, setupFen, START, type Setup } from '../../lib/setup'
import { useRoomKeys } from '../bootcamp/parts'
import { CassieFace } from '../puzzles/shared'
import { AddPanel } from './AddPanel'

const ROLES: Role[] = ['king', 'queen', 'rook', 'bishop', 'knight', 'pawn']
/** What a click on the board does: move pieces about, take one off, or put this piece down. */
type Tool = 'move' | 'delete' | Piece
/** More than anyone scrolls through: another word finds the rest. */
const SHOWN = 80
const COPIED_MS = 1500

interface EditorProps {
  settings: Settings
  value: Setup
  onChange: (value: Setup) => void
  orientation: Color
  book: OpeningBook | null
  /** Shows the list of openings. */
  onOpenings: () => void
  /** Why it couldn't be added. */
  error?: string | null
}

/**
 * A position being set up: its board, and the card beside it (the pieces, who's to move, castling, en passant, an
 * opening to start from, and its FEN to copy or paste one in).
 */
export function useSetUp({ settings, value, onChange, orientation, book, onOpenings, error }: EditorProps) {
  const { palette } = useBoardPrefs()
  const el = useRef<HTMLDivElement>(null)
  const api = useRef<Api | null>(null)
  const [tool, setTool] = useState<Tool>('move')
  // The FEN box while it's being typed in; null shows the board's own.
  const [typed, setTyped] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const field = useRef<HTMLInputElement>(null)

  const fen = setupFen(value)
  const wrong = problem(fen)
  const passants = useMemo(() => enPassants(fen), [fen])
  const opening = book?.nameAt(fen)?.slice(4)

  // For the board's events, set up once.
  const now = useRef({ value, onChange, tool })
  useLayoutEffect(() => {
    now.current = { value, onChange, tool }
  })

  useLayoutEffect(() => {
    if (!el.current) return
    const changed = () => {
      const board = api.current?.getFen() ?? EMPTY
      if (board !== now.current.value.board) now.current.onChange({ ...now.current.value, board })
    }
    api.current = Chessground(el.current, {
      fen: now.current.value.board,
      coordinates: true,
      ranksPosition: 'left',
      animation: { enabled: true, duration: 120 },
      movable: { free: true, color: 'both', showDests: false },
      premovable: { enabled: false },
      draggable: { showGhost: true, deleteOnDropOff: true },
      highlight: { lastMove: false, check: false },
      events: {
        change: changed,
        // A piece or the eraser picked: a click puts it down or takes one off, instead of picking a piece up.
        select: (key: Key) => {
          const a = api.current
          const t = now.current.tool
          if (!a || t === 'move') return
          a.setPieces(new Map([[key, t === 'delete' ? undefined : { ...t }]]))
          a.selectSquare(null)
          changed()
        },
      },
    })
    const unwatch = freshBounds(el.current, api.current)
    return () => {
      unwatch()
      api.current?.destroy()
      api.current = null
    }
  }, [])

  // With a piece or the eraser in hand, pieces on the board aren't picked up.
  useLayoutEffect(() => {
    const moving = tool === 'move'
    api.current?.set({ orientation, movable: { color: moving ? 'both' : undefined }, draggable: { enabled: moving } })
  }, [tool, orientation])

  // A whole board put on, from the FEN, an opening or the buttons.
  useLayoutEffect(() => {
    if (api.current && api.current.getFen() !== value.board) api.current.set({ fen: value.board })
  }, [value.board])

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), COPIED_MS)
    return () => clearTimeout(timer)
  }, [copied])
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(fen)
      setCopied(true)
    } catch {
      // Not allowed to: it's picked out, ready to be copied by hand.
      field.current?.select()
    }
  }

  /** A FEN typed or pasted in: used as soon as it reads as one. */
  const onTyped = (text: string) => {
    setTyped(text)
    const next = readSetup(text, value)
    if (next) onChange(next)
  }

  // A spare piece: clicked, it's the one a click on the board puts down; dragged, it goes where it's dropped.
  const grab = (piece: Piece) => (e: PointerEvent) => {
    setTool(piece)
    // It's dropped by where the board is now (freshBounds).
    api.current?.state.dom.bounds.clear()
    if (api.current && e.button === 0) dragNewPiece(api.current.state, { ...piece }, e.nativeEvent as unknown as MouseEvent, true)
  }
  const same = (p: Piece) => typeof tool === 'object' && tool.role === p.role && tool.color === p.color
  const spares = (color: Color) =>
    ROLES.map((role) => {
      const name = `${color === 'white' ? 'White' : 'Black'} ${role}`
      return (
        <button key={name} className="su-piece" aria-pressed={same({ role, color })} onPointerDown={grab({ role, color })} onClick={(e) => e.detail === 0 && setTool({ role, color })} aria-label={name} title={name}>
          <PieceIcon role={role} color={color} />
        </button>
      )
    })
  const toolButton = (to: 'move' | 'delete', name: string, path: string) => (
    <button aria-pressed={tool === to} onClick={() => setTool(to)} aria-label={name} title={name}>
      <svg viewBox="0 0 24 24" aria-hidden>
        <path d={path} />
      </svg>
    </button>
  )

  const colors = boardColors(settings.boardTheme, palette)
  const style = { '--board-image': boardImage(colors.light, colors.dark), '--sq-light': colors.light, '--sq-dark': colors.dark } as CSSProperties
  const board = (
    <div className="board editor-board" style={style}>
      <div ref={el} className="board-cg" />
    </div>
  )
  const card = (
    <section className="an-card">
      <div className="ag-pad">
        <div className="su-pieces" role="group" aria-label="What a click on the board does">
          {spares('white')}
          {toolButton('move', 'Move pieces', 'M5 3l14 7.5-6.2 1.7L10 19z')}
          {spares('black')}
          {toolButton('delete', 'Take pieces off', 'M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13')}
        </div>
        <div className="su-two">
          <div>
            <span className="ag-label">To move</span>
            <PillTabs
              label="To move"
              value={value.turn}
              options={[
                ['w', 'White'],
                ['b', 'Black'],
              ]}
              onChange={(turn) => onChange({ ...value, turn })}
            />
          </div>
          <div>
            <span className="ag-label">Castling</span>
            <div className="su-castles">
              {CASTLES.map((c) => {
                const possible = canCastle(value.board, c)
                return (
                  <label key={c.id} className={possible ? '' : 'off'} title={c.title}>
                    <input type="checkbox" aria-label={c.title} checked={possible && value.castles[c.id]} disabled={!possible} onChange={(e) => onChange({ ...value, castles: { ...value.castles, [c.id]: e.target.checked } })} />
                    {c.label}
                  </label>
                )
              })}
            </div>
          </div>
        </div>
        <div className="su-two">
          <div>
            <label className="ag-label" htmlFor="setup-ep">
              En passant
            </label>
            <select id="setup-ep" className="su-select" value={passants.includes(value.ep) ? value.ep : '-'} disabled={!passants.length} onChange={(e) => onChange({ ...value, ep: e.target.value })}>
              <option value="-">None</option>
              {passants.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </div>
          <div>
            <span className="ag-label" id="setup-opening">
              Opening
            </span>
            <button className="su-select" disabled={!book} aria-describedby="setup-opening" title={opening} onClick={onOpenings}>
              <span>{opening ?? 'Choose one'}</span>
              <NavIcon name="next" />
            </button>
          </div>
        </div>
        <div>
          <label className="ag-label" htmlFor="setup-fen">
            FEN
          </label>
          <div className="ag-row-in">
            <input
              id="setup-fen"
              ref={field}
              className="input mono"
              value={typed ?? fen}
              onChange={(e) => onTyped(e.target.value)}
              onBlur={() => setTyped(null)}
              onFocus={(e) => e.currentTarget.select()}
              spellCheck={false}
              autoComplete="off"
            />
            <button className="su-copy" onClick={() => void copy()} aria-label={copied ? 'Copied' : 'Copy FEN'} title={copied ? 'Copied' : 'Copy FEN'}>
              <svg viewBox="0 0 24 24" aria-hidden>
                <path d={copied ? 'm5 12.5 4.5 4.5L19 7.5' : 'M8 8V4.5h11.5V16H16M4.5 8H16v11.5H4.5z'} />
              </svg>
            </button>
          </div>
        </div>
        <div className="su-words">
          <button onClick={() => onChange(readSetup(`${START} w KQkq -`)!)}>Starting position</button>
          <button onClick={() => onChange(readSetup(`${EMPTY} w - -`)!)}>Clear board</button>
        </div>
        {/* Room for it always, so nothing moves as it comes and goes. */}
        <p className="su-wrong" role="status">
          {wrong ?? error}
        </p>
      </div>
    </section>
  )
  return { board, card, fen, wrong, opening }
}

/** Every named opening, to start a position from. */
export function Openings({ book, onPick }: { book: OpeningBook; onPick: (fen: string) => void }) {
  const [search, setSearch] = useState('')
  const deferred = useDeferredValue(search)
  const found = useMemo(() => searchOpenings(book.all(), deferred), [book, deferred])
  return (
    <section className="an-card ag-fill">
      <div className="ag-pad">
        <input className="input" type="search" placeholder="Search openings" aria-label="Search openings" value={search} onChange={(e) => setSearch(e.target.value)} autoFocus spellCheck={false} />
      </div>
      {found.length ? (
        <ScrollArea key={deferred} label="Openings">
          <div className="ag-list">
            {found.slice(0, SHOWN).map((o) => (
              <button key={o.name} className="ag-item su-opening" title={o.name} onClick={() => onPick(o.fen)}>
                <span>{o.eco}</span>
                <span>{o.name}</span>
              </button>
            ))}
            {found.length > SHOWN && <p className="ag-note">{found.length - SHOWN} more. Add a word to narrow it down.</p>}
          </div>
        </ScrollArea>
      ) : (
        <p className="ag-note su-none">No opening by that name.</p>
      )}
    </section>
  )
}

interface Props extends Omit<EditorProps, 'onOpenings'> {
  active: boolean
  title: string
  /** The one thing to do with it. */
  label: string
  /** Offers playing it on against Cassie. */
  cassie?: boolean
  onFlip: () => void
  onBack: () => void
  onDone: (fen: string, name: string | undefined) => void
}

/** Setting a position up where the board is, with Back to where you were. */
export function SetUp({ active, title, label, cassie = false, onFlip, onBack, onDone, ...editor }: Props) {
  const { settings, orientation, book, value, onChange } = editor
  const [picking, setPicking] = useState(false)
  const { board, card, fen, wrong, opening } = useSetUp({ ...editor, onOpenings: () => across('panel', 'forward', () => setPicking(true)) })
  useRoomKeys(active, onFlip)
  const player = (c: Color) => <PlayerBar color={c} name={c === 'white' ? 'White' : 'Black'} captured={NONE} advantage={0} />
  const foot: ReactNode = (
    <>
      {cassie && (
        <button
          className="icon-btn rp-round an-cassie"
          onClick={() => playItOut(fen, orientation)}
          disabled={Boolean(wrong) || !canPlayOut(fen)}
          aria-label="Play it out"
          title="Play it out: play this position on against Cassie, from the side at the bottom"
        >
          <CassieFace />
        </button>
      )}
      <button className="icon-btn rp-round" onClick={onFlip} aria-label="Flip board" title="Flip board (F)">
        <SolidIcon name="flip" />
      </button>
    </>
  )
  return (
    <>
      <section className="board-column">
        {player(orientation === 'white' ? 'black' : 'white')}
        <div className="board-row bc-no-eval">
          <EvalBar score={null} orientation={orientation} active={false} theme={settings.boardTheme} />
          {board}
        </div>
        {player(orientation)}
      </section>
      {picking && book ? (
        <AddPanel title="Openings" onBack={() => across('panel', 'back', () => setPicking(false))} foot={foot}>
          <Openings
            book={book}
            onPick={(picked) =>
              across('panel', 'back', () => {
                onChange(readSetup(picked, value) ?? value)
                setPicking(false)
              })
            }
          />
        </AddPanel>
      ) : (
        <AddPanel
          title={title}
          onBack={onBack}
          foot={foot}
          action={
            <button className="rv-go" disabled={Boolean(wrong)} onClick={() => onDone(fen, opening)}>
              {label}
              <NavIcon name="next" />
            </button>
          }
        >
          {card}
        </AddPanel>
      )}
    </>
  )
}

const NONE: [] = []
