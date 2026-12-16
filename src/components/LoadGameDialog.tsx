import { DEFAULT_POSITION, validateFen } from 'chess.js'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import * as chesscom from '../lib/chesscom'
import type { Color } from '../lib/evaluation'
import * as lichess from '../lib/lichess'
import { writeSession } from '../lib/session'
import type { Settings } from '../lib/settings'
import { createTree, guessSide, mainline, mainlineToPgn, treeFromPgn } from '../lib/tree'
import { PillTabs } from './PillTabs'
import { Tabs } from './Tabs'

/** A game: `watching` when the player was neither side (the coach then names the sides). */
export type LoadRequest = { kind: 'pgn'; pgn: string; orientation?: Color; watching?: boolean } | { kind: 'fen'; fen: string }

type Side = Color | 'neither'
const SIDES: [Side, string][] = [
  ['white', 'White'],
  ['black', 'Black'],
  ['neither', 'Neither'],
]

/** What the dialog says when a game can't be read. */
export function loadError(err: unknown): string {
  return err instanceof Error ? err.message.replace(/^Invalid PGN: /, 'Couldn’t read that PGN: ') : 'Couldn’t read that game.'
}

/**
 * Puts a game from the dialog in the session for Analysis to open, as My games does. Returns an error
 * message, or null. A game is reviewed straight away when the settings say so; a position opens on the engine.
 */
function writeLoaded(req: LoadRequest, autoReview: boolean): string | null {
  try {
    if (req.kind === 'pgn') {
      const { tree } = treeFromPgn(req.pgn)
      writeSession({ pgn: req.pgn, orientation: req.orientation ?? 'white', watching: req.watching || undefined, currentPly: 0, evals: {}, review: autoReview && mainline(tree).length > 1, seenAt: Date.now() })
    } else {
      const headers: Record<string, string> = req.fen === DEFAULT_POSITION ? {} : { SetUp: '1', FEN: req.fen }
      writeSession({ pgn: mainlineToPgn(createTree(req.fen), headers), orientation: req.fen.split(' ')[1] === 'b' ? 'black' : 'white', currentPly: 0, evals: {}, engine: true, seenAt: Date.now() })
    }
    return null
  } catch (err) {
    return loadError(err)
  }
}

/** A position from the board editor, in the session for Analysis to open on the engine. */
export const writePosition = (fen: string) => writeLoaded({ kind: 'fen', fen }, false)

interface OpenProps {
  open: boolean
  onClose: () => void
  settings: Settings
  updateSettings: (patch: Partial<Settings>) => void
  /** The game is in the session: show it in Analysis. */
  onOpenAnalysis: () => void
  /** The tab it opens on, when the button said which ("Paste a PGN"). */
  first?: Tab
}

/**
 * The dialog on a page other than Analysis. Analysis opens only once there's a game, straight onto it:
 * opening it first, under the dialog, showed the last game (its review settling in) and then swapped it out.
 */
export function OpenGameDialog({ open, onClose, settings, updateSettings, onOpenAnalysis, first }: OpenProps) {
  return (
    <LoadGameDialog
      open={open}
      first={first}
      onClose={onClose}
      onLoad={(req) => {
        const err = writeLoaded(req, settings.autoReview)
        if (!err) onOpenAnalysis()
        return err
      }}
      chesscomUser={settings.chesscomUser}
      onChesscomUser={(chesscomUser) => updateSettings({ chesscomUser })}
      lichessUser={settings.lichessUser}
      onLichessUser={(lichessUser) => updateSettings({ lichessUser })}
    />
  )
}

interface Props {
  open: boolean
  onClose: () => void
  onLoad: (req: LoadRequest) => string | null // returns an error message, or null on success
  chesscomUser: string
  onChesscomUser: (name: string) => void
  lichessUser: string
  onLichessUser: (name: string) => void
  first?: Tab
}

type Tab = 'chesscom' | 'lichess' | 'pgn' | 'fen'

/** What the games list needs from a site's game, Chess.com's or Lichess's. */
interface ListedGame {
  url: string
  pgn: string
  timeControl: string
  endTime: number
  white: { username: string; rating?: number }
  black: { username: string; rating?: number }
  opening?: string
}

interface Source<G extends ListedGame> {
  name: string
  fetchGames: (username: string) => Promise<G[]>
  outcomeFor: (game: G, username: string) => 'win' | 'loss' | 'draw'
  empty: string
}

const CHESSCOM: Source<chesscom.ChesscomGame> = {
  name: 'Chess.com',
  fetchGames: (u) => chesscom.fetchRecentGames(u),
  outcomeFor: chesscom.outcomeFor,
  empty: 'No standard games in the last few months.',
}

const LICHESS: Source<lichess.LichessGame> = {
  name: 'Lichess',
  fetchGames: (u) => lichess.fetchRecentGames(u),
  outcomeFor: lichess.outcomeFor,
  empty: 'No standard games yet.',
}

const isWhite = (g: ListedGame, user: string) => g.white.username.toLowerCase() === user.toLowerCase()

export function relativeDate(epochSeconds: number) {
  const days = Math.floor((Date.now() / 1000 - epochSeconds) / 86400)
  if (days <= 0) return 'Today'
  if (days === 1) return 'Yesterday'
  if (days < 7) return `${days} days ago`
  return new Date(epochSeconds * 1000).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function GamesTab<G extends ListedGame>({ source, user, onUser, onPick }: { source: Source<G>; user: string; onUser: (u: string) => void; onPick: (g: G, user: string) => void }) {
  const [input, setInput] = useState(user)
  const [games, setGames] = useState<G[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fetchedFor, setFetchedFor] = useState('')

  const load = async (name: string) => {
    if (!name.trim()) return
    setLoading(true)
    setError(null)
    try {
      const list = await source.fetchGames(name)
      setGames(list)
      setFetchedFor(name.trim())
      onUser(name.trim())
    } catch (err) {
      setError(err instanceof Error ? err.message : `Could not reach ${source.name}.`)
      setGames(null)
    } finally {
      setLoading(false)
    }
  }

  // Fetch straight away when we remember the username.
  const autoLoaded = useRef(false)
  useEffect(() => {
    if (!autoLoaded.current && user) {
      autoLoaded.current = true
      void load(user)
    }
  }, [])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    void load(input)
  }

  return (
    <div className="tab-body">
      <form className="inline-form" onSubmit={submit}>
        <input
          className="input"
          placeholder={`${source.name} username`}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          autoFocus
          spellCheck={false}
        />
        <button className="btn primary" disabled={loading || !input.trim()}>
          {loading ? 'Loading…' : 'Get games'}
        </button>
      </form>
      {error && <p className="form-error">{error}</p>}
      {games && games.length === 0 && <p className="muted">{source.empty}</p>}
      {games && games.length > 0 && (
        <ul className="game-list">
          {games.map((g) => {
            const outcome = source.outcomeFor(g, fetchedFor)
            const meWhite = isWhite(g, fetchedFor)
            const opp = meWhite ? g.black : g.white
            return (
              <li key={g.url}>
                <button className="game-row" onClick={() => onPick(g, fetchedFor)}>
                  <span className={`outcome ${outcome}`}>{outcome === 'win' ? 'W' : outcome === 'loss' ? 'L' : 'D'}</span>
                  <span className="game-players">
                    <span className="game-opponent">
                      <span className={`dot ${meWhite ? 'black' : 'white'}`} />
                      {opp.username} {opp.rating != null && <span className="muted">({opp.rating})</span>}
                    </span>
                    <span className="game-sub muted">{g.opening ?? 'Unknown opening'}</span>
                  </span>
                  <span className="game-meta">
                    <span>{g.timeControl === '-' ? 'Unlimited' : chesscom.formatTimeControl(g.timeControl)}</span>
                    <span className="muted">{relativeDate(g.endTime)}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

export function LoadGameDialog({ open, onClose, onLoad, chesscomUser, onChesscomUser, lichessUser, onLichessUser, first }: Props) {
  // Open on the site the player uses, when we only know one of their usernames.
  const [tab, setTab] = useState<Tab>(first ?? (lichessUser && !chesscomUser ? 'lichess' : 'chesscom'))
  const [pgn, setPgn] = useState('')
  // Which side the player had, for the coach: picked, or guessed from the names in the PGN.
  const [side, setSide] = useState<Side | null>(null)
  const pickedSide = side ?? guessSide(pgn, [chesscomUser, lichessUser])
  const [fen, setFen] = useState('')
  const [error, setError] = useState<string | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const d = dialog.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  const finish = (req: LoadRequest) => {
    const err = onLoad(req)
    setError(err)
    if (!err) onClose()
  }

  return (
    <dialog
      ref={dialog}
      className="dialog"
      onClose={() => {
        onClose()
        // The browser hands focus back to the "Load game" button; drop it so no stray focus ring lingers.
        requestAnimationFrame(() => (document.activeElement as HTMLElement | null)?.blur())
      }}
      onClick={(e) => {
        if (e.target === dialog.current) onClose() // backdrop click
      }}
    >
      <div className="dialog-inner">
        <header className="dialog-header">
          <h2>Load a game</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </header>
        <Tabs
          value={tab}
          onSelect={(id) => {
            setTab(id)
            setError(null)
          }}
          items={[
            { id: 'chesscom', label: 'Chess.com' },
            { id: 'lichess', label: 'Lichess' },
            { id: 'pgn', label: 'PGN' },
            { id: 'fen', label: 'FEN' },
          ]}
        />

        {open && tab === 'chesscom' && (
          <GamesTab
            key="chesscom"
            source={CHESSCOM}
            user={chesscomUser}
            onUser={onChesscomUser}
            onPick={(g, user) => finish({ kind: 'pgn', pgn: g.pgn, orientation: isWhite(g, user) ? 'white' : 'black' })}
          />
        )}

        {open && tab === 'lichess' && (
          <GamesTab
            key="lichess"
            source={LICHESS}
            user={lichessUser}
            onUser={onLichessUser}
            onPick={(g, user) => finish({ kind: 'pgn', pgn: g.pgn, orientation: isWhite(g, user) ? 'white' : 'black' })}
          />
        )}

        {tab === 'pgn' && (
          <form
            className="tab-body"
            onSubmit={(e) => {
              e.preventDefault()
              if (!pickedSide) return
              finish({ kind: 'pgn', pgn, orientation: pickedSide === 'black' ? 'black' : 'white', watching: pickedSide === 'neither' })
            }}
          >
            <textarea
              className="input textarea"
              placeholder={'[Event "Live Chess"]\n…\n1. e4 e5 2. Nf3 Nc6 …'}
              value={pgn}
              onChange={(e) => setPgn(e.target.value)}
              spellCheck={false}
              autoFocus
            />
            {error && <p className="form-error">{error}</p>}
            <div className="form-actions pgn-actions">
              <div className="pgn-side">
                <span aria-hidden>You played</span>
                <PillTabs label="You played" value={(pickedSide ?? '') as Side} options={SIDES} onChange={setSide} />
              </div>
              <button className="btn primary" disabled={!pgn.trim() || !pickedSide}>
                Load PGN
              </button>
            </div>
          </form>
        )}

        {tab === 'fen' && (
          <form
            className="tab-body"
            onSubmit={(e) => {
              e.preventDefault()
              const check = validateFen(fen.trim())
              if (!check.ok) return setError(check.error ?? 'Invalid FEN')
              finish({ kind: 'fen', fen: fen.trim() })
            }}
          >
            <input
              className="input mono"
              placeholder="rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1"
              value={fen}
              onChange={(e) => setFen(e.target.value)}
              spellCheck={false}
              autoFocus
            />
            {error && <p className="form-error">{error}</p>}
            <div className="form-actions">
              <button className="btn primary" disabled={!fen.trim()}>
                Set position
              </button>
            </div>
          </form>
        )}
      </div>
    </dialog>
  )
}
