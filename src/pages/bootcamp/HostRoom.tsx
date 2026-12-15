import { DEFAULT_POSITION } from 'chess.js'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnalysisSettings } from '../../components/AnalysisSettings'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { Explorer } from '../../components/Explorer'
import { loadError, LoadGameDialog, type LoadRequest } from '../../components/LoadGameDialog'
import { MoveList } from '../../components/MoveList'
import { MovePreview, type Preview } from '../../components/MovePreview'
import { PencilIcon, SolidIcon } from '../../components/NavIcons'
import { ShareDialog } from '../../components/ShareDialog'
import { ToolFan } from '../../components/ToolFan'
import { LEFT_ALONE_MS, useAwake } from '../../lib/awake'
import type { Identity } from '../../lib/bootcamp/sealed'
import { across, useTabsAcross } from '../../lib/across'
import { verdictColor } from '../../lib/classify'
import { moveHeadline } from '../../lib/commentary'
import type { Color } from '../../lib/evaluation'
import { openingOf, type OpeningBook } from '../../lib/openings'
import { encodeShare, toSharedGame } from '../../lib/share'
import { mainline, ROOT_ID, turnAt } from '../../lib/tree'
import { ClassIcon } from '../../components/ClassIcon'
import { AddGame, ownBoard, type Adding } from '../addGame/AddGame'
import { GamesList } from '../addGame/GamesList'
import { gameFromFen, gameFromPgn } from '../../lib/newGames'
import { GAMES_MAX } from '../../lib/savedGames'
import { BackButton, RoomBoard, RoomSteps, Seats, useRoomEngine, useRoomKeys, type RoomProps } from './parts'
import { currentGame, useHost, type HostState } from './useHost'

type Tab = 'analysis' | 'games' | 'openings'
const TABS: [Tab, string][] = [
  ['analysis', 'Analysis'],
  ['games', 'Games'],
  ['openings', 'Openings'],
]

/** How long ending it waits for a connection. */
const END_WAIT_MS = 5000
const TAB_ORDER = TABS.map(([id]) => id)

/** The address people join at. */
export const inviteLink = (code: string) => `${location.origin}/bootcamp/${code}`

function InviteDialog({ code, onClose }: { code: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const [copied, setCopied] = useState(false)
  useEffect(() => dialog.current?.showModal(), [])
  const close = () => dialog.current?.close()
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(inviteLink(code))
      setCopied(true)
    } catch {
      // Not allowed to: it's picked out, ready to be copied by hand.
      field.current?.select()
    }
  }
  return (
    <dialog ref={dialog} className="dialog confirm-dialog bc-invite" onClose={() => setTimeout(onClose, 160)} onClick={(e) => e.target === dialog.current && close()}>
      <div className="dialog-inner">
        <header className="dialog-header">
          <h2>Invite people</h2>
          <button className="icon-btn" onClick={close} aria-label="Close">
            ✕
          </button>
        </header>
        <p>Anyone with this link can join on a computer, up to 8 people including you. They don’t need an account.</p>
        <div className="bc-link">
          <input ref={field} className="input" readOnly value={inviteLink(code)} aria-label="Invite link" onFocus={(e) => e.target.select()} />
          <button onClick={() => void copy()}>{copied ? 'Copied' : 'Copy'}</button>
        </div>
      </div>
    </dialog>
  )
}

interface Props extends RoomProps {
  me: Identity
  initial: HostState
  book: OpeningBook | null
  /** Just started: opens on the invite. */
  fresh: boolean
  /** The account that started it is no longer logged in here. */
  over: boolean
  onChange: (s: HostState) => void
  onEnd: () => void
}

/** Your bootcamp: the analysis board with everyone's seats over it, and a tab for the games you've lined up. */
export function HostRoom({ me, initial, book, fresh, over, onChange, onEnd, ...room }: Props) {
  const { settings, updateSettings, status, active } = room
  const { state, online, actions } = useHost(me, initial, onChange)
  const { people, mover } = state.room
  const mine = mover === me.id
  // Alone in it, you may have left it open.
  useAwake(active, people.length > 1 ? undefined : LEFT_ALONE_MS)
  const game = currentGame(state)
  const node = game.tree.nodes[game.at] ?? game.tree.nodes[ROOT_ID]

  const [tab, goTab, setTab] = useTabsAcross<Tab>(TAB_ORDER, 'analysis')
  const [orientation, setOrientation] = useState<Color>('white')
  const [engineOn, setEngineOn] = useState(true)
  const [inviting, setInviting] = useState(fresh)
  const [loading, setLoading] = useState(false)
  const [adding, setAdding] = useState<Adding | null>(null)
  const [added, setAdded] = useState<number | null>(null)
  const [sharing, setSharing] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [ending, setEnding] = useState(false)
  const [preview, setPreview] = useState<Preview | null>(null)
  const engine = useRoomEngine(room, game.tree, node, engineOn, book, ownBoard(adding) || loading || inviting || sharing)
  const flip = useCallback(() => setOrientation((o) => (o === 'white' ? 'black' : 'white')), [])
  useRoomKeys(active && !adding, flip, mine ? actions.step : undefined)

  const opening = useMemo(
    () => (book ? openingOf(book, engine.path)?.name : undefined) ?? (game.tree.nodes[ROOT_ID].fen === DEFAULT_POSITION ? 'Starting position' : 'Custom position'),
    [book, engine.path, game.tree],
  )
  const playLine = (pv: string[], count: number) => {
    if (mine) actions.playLine(pv.slice(0, count))
  }

  const load = (req: LoadRequest): string | null => {
    // Passed on since the dialog opened: the board is only changed by whoever has it.
    if (!mine) return 'Someone else has the board.'
    try {
      const loaded = req.kind === 'fen' ? gameFromFen(req.fen) : { ...gameFromPgn(req.pgn), orientation: req.orientation }
      const result = actions.load(loaded)
      if ('problem' in result) return result.problem
      if (loaded.orientation) setOrientation(loaded.orientation)
      return null
    } catch (err) {
      return loadError(err)
    }
  }

  // Its account is gone from this browser (logged out, or another logged in): it ends for everyone, once there's a
  // line to say so on, or without one if it doesn't come.
  const endNow = useRef(() => {})
  useEffect(() => {
    endNow.current = () => {
      actions.end()
      onEnd()
    }
  })
  useEffect(() => {
    if (!over) return
    const timer = setTimeout(() => endNow.current(), online ? 0 : END_WAIT_MS)
    return () => clearTimeout(timer)
  }, [over, online])

  const line = useMemo(() => mainline(game.tree), [game.tree])
  const headers = game.headers ?? {}
  const listed = useMemo(() => state.games.map((g) => ({ id: g.id, name: g.name, start: g.tree.nodes[ROOT_ID].fen, plies: mainline(g.tree).length - 1 })), [state.games])

  const moverName = people.find((p) => p.id === mover)?.name
  return (
    <>
      <main className="layout">
        {!ownBoard(adding) && (
          <RoomBoard
            settings={settings}
            tree={game.tree}
            node={node}
            orientation={orientation}
            engineOn={engineOn}
            score={engine.score}
            arrows={engine.arrows}
            verdict={engine.review?.cls}
            drawn={game.shapes}
            onMove={mine ? actions.play : undefined}
            onDraw={mine ? actions.draw : undefined}
          />
        )}
        {adding ? (
          <AddGame
            adding={adding}
            onAdding={setAdding}
            settings={settings}
            book={book}
            active={active}
            fen={node.fen}
            orientation={orientation}
            onFlip={flip}
            onAdd={actions.add}
            onAdded={(first) =>
              across('panel', 'back', () => {
                setAdded(first)
                setAdding(null)
                setTab('games')
              })
            }
          />
        ) : (
          <aside className="panel">
            <div className="an">
              <div className="an-top">
                <BackButton label="End bootcamp" onClick={() => setEnding(true)} />
                <h1 className="sr-only">Bootcamp</h1>
                <div className="an-tabs" role="tablist" aria-label="Bootcamp">
                  {TABS.map(([id, label]) => (
                    <button key={id} role="tab" aria-selected={tab === id} className="an-tab" onMouseDown={(e) => e.preventDefault()} onClick={() => goTab(id)}>
                      {label}
                    </button>
                  ))}
                </div>
                <ToolFan
                  tools={[
                    { label: 'Share game', icon: <SolidIcon name="share" />, onClick: () => setSharing(true), disabled: line.length < 2 },
                    { label: 'New board', icon: <SolidIcon name="newBoard" />, onClick: actions.newBoard, disabled: !mine || state.games.length >= GAMES_MAX },
                    { label: 'Set up position', icon: <PencilIcon />, onClick: () => across('panel', 'forward', () => setAdding({ view: 'setup', direct: true })) },
                    { label: 'Load game', icon: <SolidIcon name="load" />, onClick: () => setLoading(true), disabled: !mine },
                  ]}
                  onSettings={() => setSettingsOpen(true)}
                />
              </div>

              <div className="an-cards">
                <Seats people={people} me={me.id} mover={mover} host={{ onPass: actions.pass, onRemove: actions.remove, onInvite: () => setInviting(true) }}>
                  {online === false ? (
                    <span>
                      <b>You’re offline.</b> Reconnecting…
                    </span>
                  ) : mine ? (
                    <span>
                      <b>You have the board.</b> {people.length > 1 ? 'Click someone to pass it.' : 'Invite people to start.'}
                    </span>
                  ) : (
                    <>
                      <span>
                        <b>{moverName} has the board.</b>
                      </span>
                      <button onClick={actions.takeBack}>Take it back</button>
                    </>
                  )}
                </Seats>

                <div className="bc-tab across-cards">
                  {tab === 'analysis' && (
                    <>
                      <section className="an-card an-engine" style={{ '--engine-rows': settings.lines } as React.CSSProperties}>
                        <div className="an-verdicts">
                          <div className="move-verdict">
                            {engine.review && node.san ? (
                              <>
                                <ClassIcon cls={engine.review.cls} size={20} />
                                <span className="move-verdict-text" style={{ color: verdictColor(engine.review.cls) }}>
                                  {moveHeadline(node.san, engine.review)}
                                </span>
                              </>
                            ) : (
                              <span className="move-verdict-text">{engine.terminal ? engine.terminal.label : `${turnAt(node.fen) === 'white' ? 'White' : 'Black'} to move`}</span>
                            )}
                          </div>
                        </div>
                        {engine.lines(() => setEngineOn((on) => !on), playLine, setPreview)}
                      </section>
                      <section className="an-card an-moves">
                        <p className="an-opening" title={opening}>
                          {opening}
                        </p>
                        <MoveList tree={game.tree} currentId={node.id} onSelect={mine ? actions.select : () => {}} report={{ moves: engine.moves }} emptyText="Make a move on the board, or load a game in Games." />
                      </section>
                    </>
                  )}
                  {tab === 'games' && (
                    <GamesList
                      games={listed}
                      current={game.id}
                      reveal={added}
                      locked={!mine}
                      onOpen={(id) => {
                        const side = state.games.find((g) => g.id === id)?.orientation
                        if (side && id !== game.id) setOrientation(side)
                        actions.open(id)
                      }}
                      onRename={actions.rename}
                      onRemove={actions.removeGame}
                      onAdd={() => across('panel', 'forward', () => setAdding({ view: 'ways' }))}
                    />
                  )}
                  {tab === 'openings' && (
                    <section className="an-card an-openings">
                      <Explorer fen={node.fen} opening={opening} onPlay={(uci) => playLine([uci], 1)} onPreview={setPreview} />
                    </section>
                  )}
                </div>
              </div>

              <div className="an-foot">
                <button className="icon-btn rp-round" onClick={flip} aria-label="Flip board" title="Flip board (F)">
                  <SolidIcon name="flip" />
                </button>
                {mine && <RoomSteps back={Boolean(node.parentId)} more={node.children.length > 0} step={actions.step} />}
              </div>
            </div>
          </aside>
        )}
      </main>

      <MovePreview preview={preview} orientation={orientation} theme={settings.boardTheme} />
      {sharing && (
        <ShareDialog
          onClose={() => setSharing(false)}
          line={line}
          currentNode={node}
          headers={headers}
          orientation={orientation}
          report={null}
          boardTheme={settings.boardTheme}
          getToken={() => encodeShare(toSharedGame(line, headers, orientation, null))}
        />
      )}
      <LoadGameDialog
        open={loading}
        onClose={() => setLoading(false)}
        onLoad={load}
        chesscomUser={settings.chesscomUser}
        lichessUser={settings.lichessUser}
        // A name looked up here can be a student's: it isn't kept as yours.
        onChesscomUser={() => {}}
        onLichessUser={() => {}}
      />
      {inviting && <InviteDialog code={me.id} onClose={() => setInviting(false)} />}
      {settingsOpen && <AnalysisSettings settings={settings} status={status} onChange={updateSettings} onClose={() => setSettingsOpen(false)} initialTab="engine" />}
      {ending && (
        <ConfirmDialog
          title="End this bootcamp?"
          confirm="End bootcamp"
          cancel="Keep going"
          danger
          onConfirm={() => {
            actions.end()
            onEnd()
          }}
          onClose={() => setEnding(false)}
        >
          <p>It ends for everyone, and its games aren’t kept.</p>
        </ConfirmDialog>
      )}
    </>
  )
}
