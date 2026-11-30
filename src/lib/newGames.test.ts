import { describe, expect, it } from 'vitest'
import { nameGames, nextName, onlyNew, readFen, readPgn, sourceOf } from './newGames'
import { addLine, createTree, mainline, ROOT_ID } from './tree'

describe('a pasted game', () => {
  const pgn = '[White "Anderssen"]\n[Black "Kieseritzky"]\n\n1. e4 e5 2. f4 exf4 *'
  it('is named after its players, and shown from your side', () => {
    const game = readPgn(pgn, ['kieseritzky'])
    expect(game).toMatchObject({ name: 'Anderssen – Kieseritzky', orientation: 'black', watching: false })
    expect(mainline(game.tree)).toHaveLength(5)
    expect(readPgn(pgn)).toMatchObject({ orientation: 'white', watching: true })
  })
  it('can be moves alone', () => {
    expect(readPgn('1. d4 d5 2. c4')).toMatchObject({ name: undefined, kind: 'Game' })
  })
  it('says why it can’t be read', () => {
    expect(() => readPgn('1. e4 Zoë')).toThrow(/^Couldn’t read/)
  })
})

describe('a pasted position', () => {
  it('can leave out its counts', () => {
    const game = readFen(' 8/8/8/4k3/8/8/4P3/4K3 b - -\n')
    expect(game).toMatchObject({ kind: 'Position', orientation: 'black' })
    expect(mainline(game.tree)[0].fen).toBe('8/8/8/4k3/8/8/4P3/4K3 b - - 0 1')
    expect(mainline(readFen('8/8/8/4k3/8/8/4P3/4K3 w - - 3 40').tree)[0].fen).toBe('8/8/8/4k3/8/8/4P3/4K3 w - - 3 40')
  })
  it('says why it can’t be used', () => {
    expect(() => readFen('8/8/8/8/8/8/4P3/4K3 w - - 0 1')).toThrow(/^That FEN can’t be used/)
    expect(() => readFen('hello')).toThrow(/FEN/)
  })
})

describe('names', () => {
  it('number on from the highest', () => {
    expect(nextName('Board', ['Board 1', 'Board 4', 'Board two', 'My Board 9'])).toBe('Board 5')
    const tree = createTree()
    expect(nameGames([{ kind: 'Game', tree }, { kind: 'Game', tree }, { kind: 'Position', tree, name: 'Lucena' }], ['Game 1']).map((g) => g.name)).toEqual(['Game 2', 'Game 3', 'Lucena'])
  })
})

describe('a game that’s in the list already', () => {
  const list = [{ id: 1 }, { id: 2, from: sourceOf(readPgn('1. e4 e5 2. Nf3')) }, { id: 3, from: sourceOf(readFen('8/8/8/4k3/8/8/4P3/4K3 w - -')) }]
  it('isn’t added again, however it’s pasted', () => {
    expect(onlyNew([readPgn('1.e4 {best} e5\n2.Nf3 *')], list)).toEqual({ fresh: [], had: 2 })
    expect(onlyNew([readFen('8/8/8/4k3/8/8/4P3/4K3 w - - 0 1')], list)).toEqual({ fresh: [], had: 3 })
  })
  it('leaves the others, each once', () => {
    const other = readPgn('1. e4 c5')
    expect(onlyNew([readPgn('1. e4 e5 2. Nf3'), other, readPgn('1. e4 c5')], list)).toEqual({ fresh: [other], had: 2 })
  })
  it('is another once a move differs', () => {
    expect(onlyNew([readPgn('1. e4 e5 2. Nc3')], list).had).toBeNull()
    expect(sourceOf({ kind: 'Game', tree: addLine(createTree(), ROOT_ID, ['e2e4', 'e7e5', 'g1f3']).tree })).toBe(list[1].from)
  })
})
