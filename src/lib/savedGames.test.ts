import { beforeEach, describe, expect, it } from 'vitest'
import { addSaved, GAMES_MAX, packGame, removeSaved, sameGame, savedGames, unpackGame, updateSaved, type SavedGame } from './savedGames'
import { addLine, addMove, createTree, mainline, ROOT_ID, treeFromPgn } from './tree'

function memory(): Storage {
  const data = new Map<string, string>()
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k), clear: () => data.clear(), key: () => null, length: 0 } as Storage
}
let storage: Storage
beforeEach(() => {
  storage = memory()
})
const board = (name: string, seenAt = 1, ucis: string[] = []): Omit<SavedGame, 'id'> => {
  const t = addLine(createTree(), ROOT_ID, ucis)
  return { ...packGame({ tree: t.tree, at: t.nodeId, orientation: 'white', board: true }, seenAt), name }
}
const names = () => savedGames(storage).map((g) => g.name)

describe('a saved game', () => {
  it('comes back with its side lines in order, its clocks, and where it was left', () => {
    const main = treeFromPgn('[White "A"]\n\n1. e4 {[%clk 0:05:00]} e5 {[%clk 0:04:58]} 2. Nf3 Nc6 *')
    const line = mainline(main.tree)
    const side = addLine(main.tree, line[1].id, ['c7c5', 'g1f3'])
    const other = addMove(side.tree, line[1].id, 'e6')!
    const back = unpackGame({ ...packGame({ tree: other.tree, at: side.nodeId, headers: main.headers, orientation: 'black', watching: true }), id: 'x', name: 'x' })
    const e4 = mainline(back.tree)[1]
    expect(e4.children.map((id) => back.tree.nodes[id].san)).toEqual(['e5', 'c5', 'e6'])
    expect(e4.clock).toBe(300)
    expect(back.tree.nodes[back.at]).toMatchObject({ san: 'Nf3', fen: side.tree.nodes[side.nodeId].fen })
    expect(back).toMatchObject({ headers: { White: 'A' }, orientation: 'black', watching: true })
  })
  it('keeps a long game', () => {
    const shuffle = ['g1f3', 'g8f6', 'f3g1', 'f6g8']
    const ucis = Array.from({ length: 240 }, (_, i) => shuffle[i % 4])
    const t = addLine(createTree(), ROOT_ID, ucis)
    expect(mainline(unpackGame({ ...packGame({ tree: t.tree, at: t.nodeId, orientation: 'white' }), id: 'x', name: 'x' }).tree)).toHaveLength(241)
  })
})

describe('the list of games', () => {
  it('changes one game without undoing another tab’s changes', () => {
    const [a, b] = addSaved([board('Board 1'), board('Board 2')], null, storage)!
    // What another tab wrote since.
    storage.setItem('rookahead.boards.v1', JSON.stringify([...savedGames(storage), { ...board('From there'), id: 'there' }]))
    updateSaved(a, { name: 'Lesson' }, storage)
    expect(names()).toEqual(['Lesson', 'Board 2', 'From there'])
    removeSaved(b, storage)
    expect(names()).toEqual(['Lesson', 'From there'])
  })
  it('doesn’t bring back a game removed in another tab', () => {
    const [a] = addSaved([board('Board 1')], null, storage)!
    removeSaved(a, storage)
    updateSaved(a, { at: 3 }, storage)
    expect(names()).toEqual([])
  })
  it('makes room with the oldest clean boards, never the one open or anything named', () => {
    const ids = addSaved(Array.from({ length: GAMES_MAX }, (_, i) => board(i < 3 ? `Board ${i + 1}` : `Game ${i}`, i)), null, storage)!
    expect(addSaved([board('Board 99')], ids[0], storage)).toHaveLength(1)
    expect(names()).toContain('Board 1')
    expect(names()).not.toContain('Board 2')
    expect(savedGames(storage)).toHaveLength(GAMES_MAX)
    // Only the open one and two clean boards are left to drop.
    expect(addSaved([board('x'), board('y'), board('z')], ids[0], storage)).toBeNull()
    expect(savedGames(storage)).toHaveLength(GAMES_MAX)
  })
  it('gives the same list until it changes, and nothing for a broken one', () => {
    addSaved([board('Board 1')], null, storage)
    expect(savedGames(storage)).toBe(savedGames(storage))
    storage.setItem('rookahead.boards.v1', '{oops')
    expect(savedGames(storage)).toEqual([])
    expect(savedGames(storage)).toEqual([])
  })
  it('knows when there’s nothing to save again', () => {
    const g = board('Board 1', 1, ['e2e4', 'e7e5'])
    const back = unpackGame({ ...(JSON.parse(JSON.stringify(g)) as typeof g), id: 'x' })
    expect(sameGame(g, packGame(back))).toBe(true)
    expect(sameGame(g, packGame({ ...back, at: ROOT_ID }))).toBe(false)
    expect(sameGame(g, board('Board 1', 1, ['e2e4', 'c7c5']))).toBe(false)
  })
  it('goes on for this visit when it can’t be stored', () => {
    const full = { ...memory(), setItem: () => { throw new Error('full') } } as Storage
    addSaved([board('Board 1')], null, full)
    expect(savedGames(full).map((g) => g.name)).toEqual(['Board 1'])
    // Once it can be again, it is.
    addSaved([board('Board 2')], null, storage)
    expect(names()).toEqual(['Board 1', 'Board 2'])
  })
})
