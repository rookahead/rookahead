import { useState } from 'react'
import { PencilIcon, SolidIcon } from '../../components/NavIcons'
import { ScrollArea } from '../../components/ScrollArea'
import { mainline, turnAt } from '../../lib/tree'
import type { LessonGame } from './useHost'

const NAME_MAX = 60

/** "44 moves", or "Position, White to move" for one with none yet. */
function about({ tree }: LessonGame): string {
  const line = mainline(tree)
  const plies = line.length - 1
  if (!plies) return `Position, ${turnAt(line[0].fen) === 'white' ? 'White' : 'Black'} to move`
  const moves = Math.ceil(plies / 2)
  return moves === 1 ? '1 move' : `${moves} moves`
}

interface Props {
  games: LessonGame[]
  current: number
  /** Someone else has the board: they can be looked through, not changed. */
  locked: boolean
  onOpen: (id: number) => void
  onRename: (id: number, name: string) => void
  onRemove: (id: number) => void
  onLoad: () => void
  onSetUp: () => void
  onNew: () => void
}

/** The games and positions lined up for the bootcamp: a click puts one on everyone's board, as it was left. */
export function Games({ games, current, locked, onOpen, onRename, onRemove, onLoad, onSetUp, onNew }: Props) {
  const [naming, setNaming] = useState<number | null>(null)
  const done = (id: number, raw: string) => {
    const name = raw.trim().slice(0, NAME_MAX)
    if (name) onRename(id, name)
    setNaming(null)
  }
  return (
    <section className="an-card bc-games" aria-label="Games">
      <ScrollArea label="Games">
        <div className="bc-list">
          {games.map((g, i) => (
            <div key={g.id} className={`bc-game ${g.id === current ? 'on' : ''}`}>
              {naming === g.id ? (
                <form
                  className="bc-naming"
                  onSubmit={(e) => {
                    e.preventDefault()
                    done(g.id, new FormData(e.currentTarget).get('name') as string)
                  }}
                >
                  <span className="bc-n">{i + 1}</span>
                  <input
                    name="name"
                    className="input"
                    defaultValue={g.name}
                    maxLength={NAME_MAX}
                    aria-label="Name"
                    autoFocus
                    onFocus={(e) => e.currentTarget.select()}
                    onBlur={(e) => done(g.id, e.currentTarget.value)}
                    onKeyDown={(e) => e.key === 'Escape' && setNaming(null)}
                  />
                </form>
              ) : (
                <>
                  <button className="bc-pick" disabled={locked} aria-current={g.id === current || undefined} onClick={() => onOpen(g.id)}>
                    <span className="bc-n">{i + 1}</span>
                    <span>
                      <b>{g.name}</b>
                      <small>{about(g)}</small>
                    </span>
                  </button>
                  {g.id === current && <span className="bc-live">On the board</span>}
                  {!locked && (
                    <span className="bc-acts">
                      <button onClick={() => setNaming(g.id)}>Rename</button>
                      {games.length > 1 && <button onClick={() => onRemove(g.id)}>Remove</button>}
                    </span>
                  )}
                </>
              )}
            </div>
          ))}
        </div>
      </ScrollArea>
      <div className="bc-add">
        <button disabled={locked} onClick={onLoad}>
          <SolidIcon name="load" />
          Load game
        </button>
        <button disabled={locked} onClick={onSetUp}>
          <PencilIcon />
          Set up position
        </button>
        <button disabled={locked} onClick={onNew}>
          <SolidIcon name="newBoard" />
          New board
        </button>
      </div>
    </section>
  )
}
