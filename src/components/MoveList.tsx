import { Fragment, memo, useEffect, useMemo, useRef, type ReactNode } from 'react'
import { CLASS_INFO, NOTABLE, verdictColor, type GameReport } from '../lib/classify'
import { ROOT_ID, type GameTree, type MoveNode } from '../lib/tree'
import { formatSpent } from '../lib/clocks'
import { ClassIcon } from './ClassIcon'
import { San } from './San'

interface Props {
  tree: GameTree
  currentId: string
  onSelect: (id: string) => void
  result?: string
  /** When the game has been reviewed, moves get their classification icon (side-line moves too, once graded). */
  report?: Pick<GameReport, 'moves'> | null
  /** What an empty list says. */
  emptyText?: string
  /** Seconds each played move took, from the PGN's clocks: shown beside the move. */
  times?: Record<string, number>
  /** Moves tried on from the last one, under it (Coach's Why?): a side line of a tree that has them too. */
  tried?: { tree: GameTree; startId: string }
}

const moveNo = (ply: number) => Math.ceil(ply / 2)
const isWhiteMove = (ply: number) => ply % 2 === 1

/**
 * How long a move took: the time, and a bar growing towards it (square-rooted, so the quick moves still show),
 * in the mover's colour. The game's longest think stands out.
 */
const MoveTime = memo(function MoveTime({ seconds, longest, side }: { seconds: number | undefined; longest: number; side: 'white' | 'black' }) {
  if (seconds === undefined) return <span className="move-time" />
  const share = longest > 0 ? Math.sqrt(Math.min(1, seconds / longest)) : 0
  const most = longest > 0 && seconds === longest
  return (
    <span className={`move-time ${side} ${most ? 'longest' : ''}`} title={`${side === 'white' ? 'White' : 'Black'} took ${formatSpent(seconds)}${most ? ', the longest think' : ''}`}>
      <span className="move-time-track">
        <span className="move-time-bar" style={{ width: `${Math.max(6, share * 100)}%` }} />
      </span>
      <span className="move-time-text">{formatSpent(seconds)}</span>
    </span>
  )
})

interface MoveButtonProps {
  node: MoveNode
  current: boolean
  onSelect: (id: string) => void
  report?: Pick<GameReport, 'moves'> | null
}

// Memoised: stepping through the game changes which move is current, and only two buttons differ.
const MoveButton = memo(function MoveButton({ node, current, onSelect, report }: MoveButtonProps) {
  const verdict = report?.moves[node.id]?.cls
  return (
    <button
      className={`move ${current ? 'current' : ''}`}
      data-current={current || undefined}
      style={verdict && NOTABLE.has(verdict) ? { color: verdictColor(verdict) } : undefined}
      title={verdict && CLASS_INFO[verdict].label}
      // Don't take focus on click, so arrow-key navigation afterwards doesn't leave a focus ring behind.
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => onSelect(node.id)}
    >
      {verdict && NOTABLE.has(verdict) && <ClassIcon cls={verdict} size={15} />}
      <San san={node.san!} />
    </button>
  )
})

/** A side line rendered inline: "3… Nf6 4. d3 (4. Ng5 d5) 4… Bc5". */
function Variation({ tree, startId, currentId, onSelect, report }: { tree: GameTree; startId: string; currentId: string; onSelect: (id: string) => void; report?: Pick<GameReport, 'moves'> | null }) {
  const parts: ReactNode[] = []
  const push = (node: MoveNode, forceNumber: boolean) => {
    const white = isWhiteMove(node.ply)
    if (white || forceNumber) {
      parts.push(
        <span key={`n${node.id}`} className="var-num">
          {moveNo(node.ply)}
          {white ? '.' : '…'}
        </span>,
      )
    }
    parts.push(<MoveButton key={node.id} node={node} current={node.id === currentId} onSelect={onSelect} report={report} />)
  }

  let node = tree.nodes[startId]
  push(node, true)
  let forceNumber = false
  while (node.children.length) {
    const [main, ...alternatives] = node.children
    const next = tree.nodes[main]
    push(next, forceNumber)
    // Alternatives to `next` are written right after it, in parentheses.
    for (const alt of alternatives) {
      parts.push(
        <span key={`v${alt}`} className="subvariation">
          (<Variation tree={tree} startId={alt} currentId={currentId} onSelect={onSelect} report={report} />)
        </span>,
      )
    }
    forceNumber = alternatives.length > 0
    node = next
  }
  return <>{parts}</>
}

interface Row {
  key: string
  number: number
  white?: MoveNode
  black?: MoveNode
  /** Variations that branch off the move(s) in this row, shown underneath. */
  variations: string[]
}

/** Groups the main line into numbered rows, breaking a row wherever a variation starts. */
function buildRows(tree: GameTree): Row[] {
  const rows: Row[] = []
  let row: Row | null = null
  let parent = tree.nodes[ROOT_ID]
  while (parent.children.length) {
    const node: MoveNode = tree.nodes[parent.children[0]]
    const alternatives = parent.children.slice(1)
    if (isWhiteMove(node.ply)) {
      row = { key: node.id, number: moveNo(node.ply), white: node, variations: [] }
      rows.push(row)
    } else if (row && row.white && !row.black && !row.variations.length) {
      row.black = node
    } else {
      row = { key: node.id, number: moveNo(node.ply), black: node, variations: [] }
      rows.push(row)
    }
    // A row with variations underneath is closed: Black's reply starts a new "12… Nf6" row.
    row.variations.push(...alternatives)
    parent = node
  }
  return rows
}

// Memoised: the parent re-renders with every engine update, which leaves the list unchanged.
export const MoveList = memo(function MoveList({ tree, currentId, onSelect, result, report, times, tried, emptyText = 'Make a move on the board, or load a game to analyse.' }: Props) {
  const container = useRef<HTMLDivElement>(null)
  const scrolledAt = useRef(0)
  const rows = useMemo(() => buildRows(tree), [tree])
  const longest = times ? Math.max(0, ...Object.values(times)) : 0

  // The list getting shorter (a game's result or a draw offer taking some of its room) keeps the move on the board in view.
  useEffect(() => {
    const box = container.current
    if (!box) return
    let height = box.clientHeight
    const watch = new ResizeObserver(() => {
      const lost = height - box.clientHeight
      height = box.clientHeight
      const el = lost > 0 && box.querySelector<HTMLElement>('[data-current]')
      if (!el) return
      const under = el.getBoundingClientRect().bottom - box.getBoundingClientRect().bottom + 4
      // Only one just cut off by the change: if you had scrolled away from it, the list stays where you left it.
      if (under > 0 && under <= lost + 4) box.scrollTop += under
    })
    watch.observe(box)
    return () => watch.disconnect()
  }, [])

  useEffect(() => {
    const el = container.current?.querySelector<HTMLElement>('[data-current]')
    if (!el || !container.current) return
    const box = container.current.getBoundingClientRect()
    const r = el.getBoundingClientRect()
    // What's over the list's foot (a phone's buttons) hides moves too.
    const covered = parseFloat(getComputedStyle(container.current).scrollPaddingBottom) || 0
    const height = box.height - covered
    if (r.top < box.top + 4 || r.bottom > box.bottom - covered - 4) {
      // Glide to the move, unless the taps are quick: a glide begun again with each one just lags behind.
      const now = performance.now()
      const quick = now - scrolledAt.current < 450
      scrolledAt.current = now
      container.current.scrollBy({ top: r.top - box.top - height / 2 + r.height / 2, behavior: quick ? 'auto' : 'smooth' })
    }
  }, [currentId])

  if (!rows.length) {
    return (
      <div className="move-list empty" ref={container}>
        <p>{emptyText}</p>
      </div>
    )
  }

  return (
    <div className="move-list" ref={container}>
      {rows.map((row) => (
        <Fragment key={row.key}>
          <div className={`move-row ${times ? 'timed' : ''}`}>
            <span className="move-num">{row.number}.</span>
            {[row.white, row.black].map((node, i) => (
              <span key={i} className="move-cell">
                {node ? <MoveButton node={node} current={node.id === currentId} onSelect={onSelect} report={report} /> : i === 0 && <span className="move placeholder">…</span>}
              </span>
            ))}
            {/* Both moves' times in a column of their own at the row's end, White's over Black's. */}
            {times && (
              <span className="move-times">
                <MoveTime seconds={row.white ? times[row.white.id] : undefined} longest={longest} side="white" />
                <MoveTime seconds={row.black ? times[row.black.id] : undefined} longest={longest} side="black" />
              </span>
            )}
          </div>
          {row.variations.length > 0 && (
            <div className="variations">
              {row.variations.map((id) => (
                <div key={id} className="variation">
                  <Variation tree={tree} startId={id} currentId={currentId} onSelect={onSelect} report={report} />
                </div>
              ))}
            </div>
          )}
        </Fragment>
      ))}
      {tried && (
        <div className="variations">
          <div className="variation">
            <Variation tree={tried.tree} startId={tried.startId} currentId={currentId} onSelect={onSelect} />
          </div>
        </div>
      )}
      {result && result !== '*' && <div className="game-result">{result.replace('1/2-1/2', '½–½')}</div>}
    </div>
  )
})
