import { describe, expect, it } from 'vitest'
import { cleanName, cleanShapes, createRoom, dropPerson, LIMIT, passBoard, receive, readState, type Room } from './room'

const HOST = 'hosthosthosthost'
const join = (room: Room, id: string, name = id) => receive(room, id, { t: 'join', name })
const full = () => Array.from({ length: LIMIT - 1 }, (_, i) => `guest${i}`).reduce((r, id) => join(r, id).room, createRoom(HOST, 'Arjun'))

describe('joining', () => {
  it('gives the next seat, the host first and with the board', () => {
    const { room, effect } = join(createRoom(HOST, 'Arjun'), 'maya', ' Maya ')
    expect(room.people).toEqual([
      { id: HOST, name: 'Arjun' },
      { id: 'maya', name: 'Maya' },
    ])
    expect(room.mover).toBe(HOST)
    expect(effect).toEqual({ t: 'publish' })
  })
  it('stops at eight people: a ninth is told it’s full', () => {
    const room = full()
    expect(room.people).toHaveLength(8)
    const ninth = join(room, 'ninth')
    expect(ninth.room).toBe(room)
    expect(ninth.effect).toEqual({ t: 'full', to: 'ninth' })
  })
  it('keeps your seat when you come back, even in a full room', () => {
    const room = full()
    const back = join(room, 'guest3', 'Someone else')
    expect(back.room.people).toHaveLength(8)
    expect(back.effect).toEqual({ t: 'publish' })
  })
  it('never lets a guest join as the host', () => {
    const room = createRoom(HOST, 'Arjun')
    expect(join(room, HOST, 'Fake').room).toBe(room)
  })
  it('tells two people of the same name apart', () => {
    const room = ['a', 'b', 'c'].reduce((r, id) => join(r, id, 'Maya').room, createRoom(HOST, 'Arjun'))
    expect(room.people.map((p) => p.name)).toEqual(['Arjun', 'Maya', 'Maya 2', 'Maya 3'])
  })
  it('keeps someone removed out', () => {
    const room = dropPerson(join(createRoom(HOST, 'Arjun'), 'maya').room, 'maya', true)
    const again = join(room, 'maya')
    expect(again.room.people).toHaveLength(1)
    expect(again.effect).toEqual({ t: 'out', to: 'maya' })
  })
})

describe('the board', () => {
  const two = () => join(join(createRoom(HOST, 'Arjun'), 'maya').room, 'leo').room
  const move = { t: 'move', uci: 'e2e4', on: 'fen' } as const

  it('only takes moves, steps and arrows from whoever has it', () => {
    const room = passBoard(two(), 'maya')
    expect(receive(room, 'maya', move).effect).toEqual(move)
    expect(receive(room, 'maya', { t: 'step', to: 'prev' }).effect).toEqual({ t: 'step', to: 'prev' })
    expect(receive(room, 'maya', { t: 'draw', shapes: [], on: 'fen' }).effect).toEqual({ t: 'draw', shapes: [], on: 'fen' })
    for (const message of [move, { t: 'step', to: 'prev' }, { t: 'draw', shapes: [], on: 'fen' }]) {
      expect(receive(room, 'leo', message).effect).toBeNull()
      expect(receive(room, 'stranger', message).effect).toBeNull()
      expect(receive(two(), 'maya', message).effect).toBeNull()
    }
  })
  it('goes back to the host when given back, or when its holder leaves', () => {
    const room = passBoard(two(), 'maya')
    expect(receive(room, 'leo', { t: 'giveBack' }).room.mover).toBe('maya')
    expect(receive(room, 'maya', { t: 'giveBack' }).room.mover).toBe(HOST)
    expect(receive(room, 'maya', { t: 'leave' }).room.mover).toBe(HOST)
    expect(dropPerson(room, 'maya').mover).toBe(HOST)
  })
  it('can’t be passed to someone who isn’t there, and the host can’t be dropped', () => {
    const room = two()
    expect(passBoard(room, 'stranger')).toBe(room)
    expect(dropPerson(room, HOST)).toBe(room)
  })
  it('ignores messages that make no sense', () => {
    const room = passBoard(two(), 'maya')
    for (const junk of [null, 'move', {}, { t: 'move' }, { t: 'move', uci: 'e2e9', on: 'f' }, { t: 'step', to: 'sideways' }, { t: 'draw', shapes: 'x', on: 'f' }, { t: 'state' }, { t: 'end' }])
      expect(receive(room, 'maya', junk)).toEqual({ room, effect: null })
  })
})

describe('what comes from other people', () => {
  it('has tidy names', () => {
    expect(cleanName('  Maya \n  K  ')).toBe('Maya K')
    expect(cleanName('x'.repeat(50))).toHaveLength(20)
    expect(cleanName('‮​')).toBe('Guest')
    expect(cleanName(42)).toBe('Guest')
  })
  it('has only real arrows, and not too many', () => {
    expect(cleanShapes([{ orig: 'e2', dest: 'e4', brush: 'green', extra: '<b>' }, { orig: 'a9' }, { orig: 'd4', brush: 'evil' }, null])).toEqual([
      { orig: 'e2', dest: 'e4', brush: 'green' },
      { orig: 'd4', brush: 'green' },
    ])
    expect(cleanShapes(Array(99).fill({ orig: 'e4', brush: 'red' }))).toHaveLength(32)
    expect(cleanShapes('no')).toBeNull()
  })
  it('is only taken as the board when every part of it is right', () => {
    const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
    const good = { t: 'state', people: [{ id: HOST, name: 'Arjun' }], mover: HOST, view: { start, moves: ['e2e4'], more: false, shapes: [] } }
    expect(readState(good)).toEqual({ people: good.people, mover: HOST, view: good.view })
    expect(readState({ ...good, view: { ...good.view, start: 'nonsense' } })).toBeNull()
    expect(readState({ ...good, view: { ...good.view, moves: ['e2e5'] } })).toBeNull()
    expect(readState({ ...good, mover: 'stranger' })).toBeNull()
    expect(readState({ ...good, people: Array(9).fill(good.people[0]) })).toBeNull()
    expect(readState({ t: 'end' })).toBeNull()
  })
})
