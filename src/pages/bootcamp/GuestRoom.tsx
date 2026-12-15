import { useCallback, useEffect, useMemo, useState } from 'react'
import { AnalysisSettings } from '../../components/AnalysisSettings'
import { SolidIcon } from '../../components/NavIcons'
import { useAwake } from '../../lib/awake'
import { HOST_WAIT_MS, hostOf, type RoomState, type Shape, type StepTo } from '../../lib/bootcamp/room'
import type { Color } from '../../lib/evaluation'
import type { OpeningBook } from '../../lib/openings'
import { addLine, createTree, mainline, ROOT_ID } from '../../lib/tree'
import { BackButton, NutButton, RoomBoard, RoomSteps, Seats, useRoomEngine, useRoomKeys, type RoomProps } from './parts'
import type { useGuest } from './useGuest'

/** A move of yours shows at once; if the host's answer hasn't come by now, it goes back. */
const ANSWER_MS = 3000

/** "1:58" until `at`, counting down. */
function useCountdown(at: number | null): string {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (at === null) return
    const t = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(t)
  }, [at])
  // Before its first tick the clock may be from long ago: never more than the whole wait.
  const left = at === null ? 0 : Math.max(0, Math.min(HOST_WAIT_MS / 1000, Math.ceil((at - now) / 1000)))
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
}

interface Props extends RoomProps {
  me: string
  room: RoomState
  guest: ReturnType<typeof useGuest>
  book: OpeningBook | null
  onLeave: () => void
}

/** Someone's bootcamp: the board as they show it, everyone's seats, and an engine of your own (off at first). */
export function GuestRoom({ me, room, guest, book, onLeave, ...props }: Props) {
  const { settings, updateSettings, status, active } = props
  const { people, mover, view } = room
  const host = people.find((p) => p.id === hostOf(room))!
  const waiting = guest.online === false || guest.lostAt !== null
  const mine = mover === me && !waiting
  useAwake(active && !waiting)

  // What you've just done and the host hasn't answered yet: `on` is the board it was done on.
  const [mineNow, setMineNow] = useState<{ on: string; uci: string } | null>(null)
  const boardKey = `${view.start}|${view.moves.join(' ')}`
  const pending = mine && mineNow?.on === boardKey ? mineNow.uci : null
  useEffect(() => {
    if (!mineNow) return
    const t = setTimeout(() => setMineNow(null), ANSWER_MS)
    return () => clearTimeout(t)
  }, [mineNow])
  const { tree, node } = useMemo(() => {
    const [start, line] = boardKey.split('|')
    const made = addLine(createTree(start), ROOT_ID, [...(line ? line.split(' ') : []), ...(pending ? [pending] : [])])
    const all = mainline(made.tree)
    return { tree: made.tree, node: all[all.length - 1] }
  }, [boardKey, pending])

  const [orientation, setOrientation] = useState<Color>('white')
  const [engineOn, setEngineOn] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const engine = useRoomEngine(props, tree, node, engineOn, book, settingsOpen)
  const flip = useCallback(() => setOrientation((o) => (o === 'white' ? 'black' : 'white')), [])
  const { send } = guest
  const step = useCallback((to: StepTo) => send({ t: 'step', to }), [send])
  useRoomKeys(active, flip, mine && !pending ? step : undefined)

  const play = (move: { from: string; to: string; promotion?: string }) => {
    const uci = move.from + move.to + (move.promotion ?? '')
    setMineNow({ on: boardKey, uci })
    send({ t: 'move', uci, on: node.fen })
  }
  const draw = (shapes: Shape[]) => {
    if (JSON.stringify(shapes) !== JSON.stringify(view.shapes)) send({ t: 'draw', shapes, on: node.fen })
  }

  const left = useCountdown(guest.lostAt === null ? null : guest.lostAt + HOST_WAIT_MS)
  const moverName = people.find((p) => p.id === mover)?.name
  return (
    <>
      <main className="layout">
        <RoomBoard
          settings={settings}
          tree={tree}
          node={node}
          orientation={orientation}
          engineOn={engineOn}
          score={engine.score}
          arrows={engine.arrows}
          verdict={engine.review?.cls}
          drawn={pending ? [] : view.shapes}
          onMove={mine && !pending ? play : undefined}
          onDraw={mine && !pending ? draw : undefined}
        />
        <aside className="panel">
          <div className="an">
            <div className="an-top">
              <BackButton label="Leave" onClick={onLeave} />
              <h1 className="bc-title">{host.name}’s bootcamp</h1>
              <span className="an-end" />
              <NutButton onClick={() => setSettingsOpen(true)} />
            </div>

            <div className="an-cards">
              <Seats people={people} me={me} mover={mover}>
                {guest.online === false ? (
                  <span>
                    <b>You’re offline.</b> Reconnecting…
                  </span>
                ) : guest.lostAt !== null ? (
                  <span>
                    <b>{host.name} lost connection.</b> Waiting {left}
                  </span>
                ) : mover === me ? (
                  <>
                    <span>
                      <b>You have the board.</b> Everyone sees your moves.
                    </span>
                    <button onClick={() => send({ t: 'giveBack' })}>Give it back</button>
                  </>
                ) : (
                  <span>
                    <b>{moverName} has the board.</b> You’re following live.
                  </span>
                )}
              </Seats>
              <section className={`an-card bc-engine ${engineOn ? 'on' : ''}`} style={{ '--engine-rows': settings.lines } as React.CSSProperties}>
                {/* Its lines are only to look at: the board isn't yours to change, unless you have it. */}
                {engine.lines(
                  () => setEngineOn((on) => !on),
                  (pv) => mine && !pending && pv[0] && play({ from: pv[0].slice(0, 2), to: pv[0].slice(2, 4), promotion: pv[0][4] }),
                )}
                <p>Only you can see your engine.</p>
              </section>
            </div>

            <div className="an-foot">
              <button className="icon-btn rp-round" onClick={flip} aria-label="Flip board" title="Flip board (F)">
                <SolidIcon name="flip" />
              </button>
              {mine && <RoomSteps back={view.moves.length > 0 && !pending} more={view.more && !pending} step={step} />}
            </div>
          </div>
        </aside>
      </main>
      {settingsOpen && <AnalysisSettings settings={settings} status={status} onChange={updateSettings} onClose={() => setSettingsOpen(false)} initialTab="engine" />}
    </>
  )
}
