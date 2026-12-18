// What the host's and the guests' bootcamp share: the seats, the board with its bars, and the engine beside it.
import type { DrawShape } from '@lichess-org/chessground/draw'
import type { Key } from '@lichess-org/chessground/types'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Board } from '../../components/Board'
import { HoldButton } from '../../components/HoldButton'
import { EngineLines } from '../../components/EngineLines'
import { EvalBar } from '../../components/EvalBar'
import type { Preview } from '../../components/MovePreview'
import { NavIcon } from '../../components/NavIcons'
import { PlayerBar } from '../../components/PlayerBar'
import { Gear } from '../../components/UserCard'
import type { AnalysisResult, EngineStatus, StockfishEngine } from '../../engine/Engine'
import { terminalState, useLiveAnalysis, useSideLineReview, type PositionEval } from '../../hooks/useAnalysis'
import { useMoveSounds, useSteppedForward } from '../../hooks/useMoveSounds'
import { LIMIT, type Person, type Shape, type StepTo } from '../../lib/bootcamp/room'
import { classifyGame, type MoveClass, type MoveReview } from '../../lib/classify'
import type { Color } from '../../lib/evaluation'
import { endMarks } from '../../lib/gameEnd'
import { materialState } from '../../lib/material'
import type { OpeningBook } from '../../lib/openings'
import type { Settings } from '../../lib/settings'
import { pathTo, type GameTree, type MoveNode } from '../../lib/tree'

export interface RoomProps {
  settings: Settings
  updateSettings: (patch: Partial<Settings>) => void
  engine: StockfishEngine | null
  status: EngineStatus | null
  /** False while another page is showing: the engine pauses and the keyboard is left alone. */
  active: boolean
}

const NO_EVALS: Record<string, PositionEval> = {}

/** Your own engine on the position on the board: its lines, and (while it's on) the moves' verdicts. Nobody else sees it. */
export function useRoomEngine({ settings, engine, status, active }: RoomProps, tree: GameTree, node: MoveNode, on: boolean, book: OpeningBook | null, paused = false) {
  const ready = status?.state === 'ready'
  const path = useMemo(() => pathTo(tree, node.id), [tree, node.id])
  // The move on the board first, then the ones that led to it.
  const fens = useMemo(() => [...new Set([node.fen, path[path.length - 2]?.fen, ...path.map((n) => n.fen)])].filter((f): f is string => Boolean(f)), [node.fen, path])
  const side = useSideLineReview({ engine, ready, evals: NO_EVALS, fens, depth: settings.reviewDepth, enabled: on && active })
  const moves = useMemo<Record<string, MoveReview>>(() => (Object.keys(side.evals).length ? classifyGame(path, side.evals, book?.isBook).moves : {}), [path, side.evals, book])
  const live = useLiveAnalysis({ engine, ready, fen: node.fen, enabled: on, multiPv: settings.lines, depth: settings.liveDepth, paused: side.pending || paused || !active })
  const terminal = useMemo(() => terminalState(node.fen), [node.fen])
  const own = side.evals[node.fen]
  const shown = useMemo<AnalysisResult | null>(() => {
    if (!on) return null
    if (live.result?.lines[0]) return live.result
    if (!own) return null
    return { fen: node.fen, depth: own.depth, bestMove: own.bestMove, lines: own.pv.length ? [{ multipv: 1, depth: own.depth, score: own.score, pv: own.pv }] : [] }
  }, [on, live.result, own, node.fen])
  const score = on ? (terminal?.score ?? shown?.lines[0]?.score ?? null) : null
  const arrows = useMemo<DrawShape[]>(() => {
    if (!on || !settings.showArrows || !shown || terminal) return []
    const firsts = [...new Set(shown.lines.slice(0, Math.min(settings.lines, 3)).flatMap((l) => (l.pv[0] ? [l.pv[0].slice(0, 4)] : [])))]
    return firsts.map((m, i) => ({ orig: m.slice(0, 2) as Key, dest: m.slice(2, 4) as Key, brush: i === 0 ? 'best' : 'alt' }))
  }, [on, settings.showArrows, settings.lines, shown, terminal])
  const review = on ? moves[node.id] : undefined

  const lines = (toggle: () => void, onPlayLine: (pv: string[], count: number) => void, onPreview?: (p: Preview | null) => void) => (
    <EngineLines
      fen={node.fen}
      status={status}
      enabled={on}
      onToggle={toggle}
      result={shown}
      searching={live.searching}
      maxLines={settings.lines}
      terminal={terminal}
      reviewing={false}
      onPlayLine={onPlayLine}
      onPreview={onPreview}
      compact
    />
  )
  return { path, moves: on ? moves : {}, review, pending: on && side.pending, terminal, score, arrows, lines }
}

interface RoomBoardProps {
  settings: Settings
  tree: GameTree
  node: MoveNode
  orientation: Color
  /** Your engine's view, all of it off with the engine: the score, its arrows, the move's verdict. */
  engineOn?: boolean
  score?: ReturnType<typeof useRoomEngine>['score']
  arrows?: DrawShape[]
  verdict?: MoveClass
  /** Drawn by whoever has the board, for everyone. */
  drawn?: Shape[]
  /** You have the board. */
  onMove?: (move: { from: string; to: string; promotion?: string }) => void
  onDraw?: (shapes: Shape[]) => void
}

const ignore = () => {}

/** The board between its two player bars, with the eval bar beside it while your engine is on. */
export function RoomBoard({ settings, tree, node, orientation, engineOn = false, score = null, arrows = [], verdict, drawn, onMove, onDraw }: RoomBoardProps) {
  const material = useMemo(() => materialState(node.fen), [node.fen])
  const terminal = useMemo(() => terminalState(node.fen), [node.fen])
  const ends = useMemo(() => (terminal ? endMarks(node.fen) : []), [terminal, node.fen])
  useMoveSounds(tree, node, settings.soundVolume, Boolean(terminal))
  const steppedForward = useSteppedForward(tree, node)
  // Drawing again what's already there (the board telling us of shapes it was given) is no change.
  const shapes = useMemo(() => (drawn ?? []) as DrawShape[], [drawn])
  const draw = (now: DrawShape[]) => onDraw?.(now.flatMap((s) => (s.brush ? [s.dest ? { orig: s.orig, dest: s.dest, brush: s.brush } : { orig: s.orig, brush: s.brush }] : [])))
  const player = (c: Color) => <PlayerBar color={c} name={c === 'white' ? 'White' : 'Black'} captured={material.captured[c]} advantage={material.advantage[c]} />
  return (
    <section className="board-column">
      {player(orientation === 'white' ? 'black' : 'white')}
      <div className={`board-row ${engineOn ? '' : 'bc-no-eval'}`}>
        <EvalBar score={score} orientation={orientation} active={engineOn} theme={settings.boardTheme} />
        <Board
          fen={node.fen}
          orientation={orientation}
          lastMove={node.from && node.to ? [node.from, node.to] : undefined}
          shapes={arrows}
          theme={settings.boardTheme}
          coordinates={settings.coordinates}
          onMove={onMove ?? ignore}
          locked={!onMove}
          annotation={settings.classOnBoard ? verdict : undefined}
          ends={ends}
          legendary={steppedForward}
          drawn={shapes}
          onDraw={onDraw ? draw : undefined}
        />
      </div>
      {player(orientation)}
    </section>
  )
}

/** Left and right step through the moves (up and down to either end); F flips the board. */
export function useRoomKeys(active: boolean, flip: () => void, step?: (to: StepTo) => void) {
  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select, dialog[open]') || e.metaKey || e.ctrlKey || e.altKey) return
      const to = ({ ArrowLeft: 'prev', ArrowRight: 'next', ArrowUp: 'first', Home: 'first', ArrowDown: 'last', End: 'last' } as const)[e.key]
      if (to && step) step(to)
      else if (e.key === 'f') flip()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active, flip, step])
}

/** The move buttons, for whoever has the board. */
export function RoomSteps({ back, more, step }: { back: boolean; more: boolean; step: (to: StepTo) => void }) {
  const button = (to: StepTo, label: string, off: boolean) => (
    <HoldButton className="icon-btn rp-step" onStep={() => step(to)} disabled={off} aria-label={label} title={label}>
      <NavIcon name={to} />
    </HoldButton>
  )
  return (
    <nav className="rp-steps an-end" aria-label="Move navigation">
      {button('first', 'First move', !back)}
      {button('prev', 'Previous move', !back)}
      {button('next', 'Next move', !more)}
      {button('last', 'Last move', !more)}
    </nav>
  )
}

export function BackButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button className="icon-btn rp-round an-back" onClick={onClick} aria-label={label} title={label}>
      <NavIcon name="back" />
    </button>
  )
}

export function NutButton({ onClick }: { onClick: () => void }) {
  return (
    <button className="icon-btn rp-round an-nut" onClick={onClick} aria-label="Settings" title="Settings">
      <Gear />
    </button>
  )
}

interface SeatsProps {
  people: Person[]
  me: string
  mover: string
  /** Who has the board and what that means, and a button for it. */
  children: ReactNode
  /** The host's: passing the board, removing someone, and Invite in the first empty seat. */
  host?: { onPass: (id: string) => void; onRemove: (id: string) => void; onInvite: () => void }
}

/** The bootcamp's eight seats: whoever has the board is ringed. The host's open a small menu. */
export function Seats({ people, me, mover, children, host }: SeatsProps) {
  const [open, setOpen] = useState<string | null>(null)
  const box = useRef<HTMLElement>(null)
  const close = useCallback(() => setOpen(null), [])
  const picked = host && people.find((p) => p.id === open)
  useEffect(() => {
    if (!picked) return
    const away = (e: PointerEvent) => !(e.target as Element).closest('.bc-menu, .bc-seat') && close()
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && close()
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', esc)
    }
  }, [picked, close])

  return (
    <section ref={box} className="an-card bc-seats" aria-label={`People, ${people.length} of ${LIMIT}`}>
      <div className="bc-row">
        {Array.from({ length: LIMIT }, (_, i) => {
          const p = people[i]
          if (!p)
            return host && i === people.length ? (
              <button key="invite" className="bc-seat invite" onClick={host.onInvite} title="Invite people">
                <span className="bc-face">
                  <svg viewBox="0 0 24 24" aria-hidden>
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                </span>
                <span>Invite</span>
              </button>
            ) : (
              <span key={i} className="bc-seat" aria-hidden>
                <span className="bc-face empty" />
              </span>
            )
          const inside = (
            <>
              <span className="bc-face" aria-hidden>
                {[...p.name][0].toUpperCase()}
              </span>
              <span>{p.id === me ? 'You' : p.name}</span>
            </>
          )
          const look = `bc-seat ${p.id === mover ? 'mover' : ''} ${p.id === open ? 'open' : ''}`
          const says = p.id === mover ? `${p.name} has the board` : p.name
          return host && p.id !== me ? (
            <button key={p.id} className={look} title={says} aria-haspopup="menu" aria-expanded={p.id === open} onClick={() => setOpen(p.id === open ? null : p.id)}>
              {inside}
            </button>
          ) : (
            <span key={p.id} className={look} title={says}>
              {inside}
            </span>
          )
        })}
      </div>
      <div className="bc-now" role="status">
        {children}
      </div>
      {picked && host && (
        <div className="bc-menu" role="menu" aria-label={picked.name} style={{ '--seat': people.indexOf(picked) } as React.CSSProperties}>
          {picked.id !== mover && (
            <button
              role="menuitem"
              onClick={() => {
                host.onPass(picked.id)
                close()
              }}
            >
              Pass {picked.name} the board
            </button>
          )}
          <button
            role="menuitem"
            className="out"
            onClick={() => {
              host.onRemove(picked.id)
              close()
            }}
          >
            Remove {picked.name}
          </button>
        </div>
      )}
    </section>
  )
}
