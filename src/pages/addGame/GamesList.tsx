import { useEffect, useRef, useState } from 'react'
import { PlusIcon } from '../../components/NavIcons'
import { ScrollArea } from '../../components/ScrollArea'
import { turnAt } from '../../lib/tree'

const NAME_MAX = 60

export interface ListedGame<Id> {
  id: Id
  name: string
  start: string
  /** The main line's length in half-moves. */
  plies: number
}

/** "44 moves", or "Position, White to move" for one with none yet. */
function about({ plies, start }: ListedGame<unknown>): string {
  if (!plies) return `Position, ${turnAt(start) === 'white' ? 'White' : 'Black'} to move`
  const moves = Math.ceil(plies / 2)
  return moves === 1 ? '1 move' : `${moves} moves`
}

interface Props<Id> {
  games: ListedGame<Id>[]
  current: Id | null
  /** Scrolled to as the list opens: one just added, say. Otherwise the one on the board is. */
  reveal?: Id | null
  /** Someone else has the board: the one on it has to stay there. */
  locked?: boolean
  onOpen: (id: Id) => void
  onRename: (id: Id, name: string) => void
  onRemove: (id: Id) => void
  /** None where the page has a button of its own for it. */
  onAdd?: () => void
}

/** The games lined up (for a bootcamp, or on the Analysis board): a click puts one on the board, as it was left. */
export function GamesList<Id extends string | number>({ games, current, reveal, locked = false, onOpen, onRename, onRemove, onAdd }: Props<Id>) {
  const [naming, setNaming] = useState<Id | null>(null)
  const list = useRef<HTMLDivElement>(null)
  const [first] = useState(() => games.findIndex((g) => g.id === (reveal ?? current)))
  useEffect(() => {
    list.current?.children[first]?.scrollIntoView({ block: 'nearest' })
  }, [first])
  const done = (id: Id, raw: string) => {
    const name = raw.trim().slice(0, NAME_MAX)
    if (name) onRename(id, name)
    setNaming(null)
  }
  return (
    <section className="an-card bc-games" aria-label="Games">
      <ScrollArea label="Games">
        <div ref={list} className="bc-list">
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
                  <span className="bc-acts">
                    <button onClick={() => setNaming(g.id)}>Rename</button>
                    {games.length > 1 && !(locked && g.id === current) && <button onClick={() => onRemove(g.id)}>Remove</button>}
                  </span>
                </>
              )}
            </div>
          ))}
        </div>
      </ScrollArea>
      {onAdd && (
        <div className="bc-add">
          <button onClick={onAdd}>
            <PlusIcon />
            Add game
          </button>
        </div>
      )}
    </section>
  )
}
