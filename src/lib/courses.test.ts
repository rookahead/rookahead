import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { ALL_OPENINGS, coachWords, courseState, linesOf, lineKey, metMoves, nextUnknown, OPENINGS, openingById, posKey, searchOpenings, wrongWords } from './courses'
import { COURSES } from './courses/index'
import { PAGE_META } from './pageMeta'
import { mergePuzzles } from './syncMerge'
import { parseProgress } from './puzzleStore'
import { NOTATION } from './spoken'

const evans = openingById('evans-gambit')!
const EVANS = COURSES['evans-gambit']
const lines = linesOf(evans, EVANS)
const play = (moves: string) => {
  const chess = new Chess()
  for (const san of moves.split(' ')) chess.move(san)
  return chess
}

describe('the openings', () => {
  it('are real moves, and say how many lines their course has', () => {
    for (const o of OPENINGS) {
      expect(() => play(o.moves), o.name).not.toThrow()
      expect(o.lines, o.name).toBe(COURSES[o.id] ? linesOf(o, COURSES[o.id]).length : 0)
    }
    expect(Object.keys(COURSES).every((id) => openingById(id))).toBe(true)
  })

  it('have their page known to search engines', () => {
    for (const id of Object.keys(COURSES)) expect(PAGE_META[`/openings/${id}`]?.title, id).toContain(openingById(id)!.name)
  })
})

describe('looking for an opening', () => {
  const look = (ask: Partial<typeof ALL_OPENINGS>) => searchOpenings({ ...ALL_OPENINGS, ...ask }, COURSES).map((o) => o.id)
  it('goes by name, family, side and moves', () => {
    expect(look({ find: '', sort: 'ours' })).toEqual(OPENINGS.map((o) => o.id))
    expect(look({ find: 'SCOT' })).toEqual(['scotch-game'])
    expect(look({ find: 'caro kann' })).toEqual(['caro-kann'])
    expect(look({ find: 'italian' })).toEqual(['evans-gambit', 'giuoco-piano'])
    expect(look({ find: '1. d4 d5' })).toEqual(['caro-kann', 'jobava-london'])
    expect(look({ side: 'black' })).toEqual(['caro-kann'])
    expect(look({ find: 'zzz' })).toEqual([])
    expect(searchOpenings({ ...ALL_OPENINGS, studying: true }, COURSES, [openingById('scotch-game')!, openingById('caro-kann')!]).map((o) => o.id)).toEqual(['caro-kann', 'scotch-game'])
  })
  it('sorts by name and by rating', () => {
    expect(look({})).toEqual(['caro-kann', 'evans-gambit', 'giuoco-piano', 'jobava-london', 'scotch-game'])
    expect(look({ sort: 'low' })).toEqual(['giuoco-piano', 'scotch-game', 'jobava-london', 'caro-kann', 'evans-gambit'])
    expect(look({ sort: 'high' })).toEqual(['evans-gambit', 'giuoco-piano', 'scotch-game', 'jobava-london', 'caro-kann'])
    expect(OPENINGS[0].id).toBe('evans-gambit')
  })
  it('has a rating for every course', () => {
    for (const id of Object.keys(COURSES)) expect(openingById(id)!.rating, id).toHaveLength(2)
  })
})

describe.each(Object.values(COURSES).map((course) => [openingById(course.id)!.name, course] as const))('the %s course', (_, course) => {
  const opening = openingById(course.id)!
  const lines = linesOf(opening, course)
  const me = opening.side[0]

  it('has legal lines, each ending on your move, with an id of its own', () => {
    expect(new Set(lines.map((l) => l.id)).size).toBe(lines.length)
    for (const l of lines) {
      expect(l.id).toMatch(/^[a-z-]+$/)
      expect(play(l.all.join(' ')).turn(), l.name).not.toBe(me)
    }
  })

  it('has a word from the coach before every move of yours, without notation', () => {
    const words = coachWords(opening, course)
    for (const l of lines) {
      const chess = new Chess()
      for (const san of l.all) {
        if (chess.turn() === me) expect(words.get(posKey(chess.fen())), `${l.name}: ${san}`).toBeTruthy()
        chess.move(san)
      }
    }
    for (const said of [...words.values(), ...lines.map((l) => l.end), course.says]) expect(said).not.toMatch(NOTATION)
  })

  it('has no words left over from a line that changed', () => {
    const starts = new Set(lines.flatMap((l) => l.moves.split(' ').map((_, i, all) => all.slice(0, i).join(' '))))
    for (const key of Object.keys(course.words)) expect(starts.has(key), key).toBe(true)
  })

  it('has legal pictures and famous games that play it, and every trap has its line', () => {
    for (const s of [...course.ideas, ...course.traps]) expect(play(`${opening.moves} ${s.at}`).get(s.arrow[0] as never), s.title).toBeTruthy()
    for (const c of course.chapters) expect(() => play(`${opening.moves} ${c.at}`)).not.toThrow()
    for (const f of course.famous) {
      expect(() => play(f.moves), f.title).not.toThrow()
      // Its first moves can come in another order; the opening's position is the same.
      const at = opening.moves.split(' ').length
      expect(posKey(play(f.moves.split(' ').slice(0, at).join(' ')).fen()), f.title).toBe(posKey(play(opening.moves).fen()))
    }
    for (const t of course.traps) expect(lines.find((l) => l.id === t.line)?.name).toBe(t.title)
  })

  it('never calls its own move a bad one', () => {
    for (const l of lines) {
      const chess = new Chess()
      for (const san of l.all) {
        const fen = chess.fen()
        const mine = chess.turn() === me
        const m = chess.move(san)
        if (mine) expect(wrongWords(course, fen, m.from + m.to), `${l.name}: ${san}`).not.toBe('That one hurts you. Not good..')
      }
    }
    expect(wrongWords(course, new Chess().fen(), 'd2d4')).not.toBe('That one hurts you. Not good..')
  })

  it('always leaves you a move, however much of a line you know', () => {
    for (const l of lines) expect(metMoves(lines, l, opening.side, () => true)).toBeLessThan(l.all.length)
  })
})

describe('the moves you know', () => {
  it('are played for you at the start of the next line', () => {
    const [first, second] = lines
    expect(metMoves(lines, first, 'white', () => false)).toBe(0)
    // The two part after White's queen comes out.
    const met = metMoves(lines, second, 'white', (id) => id === first.id)
    expect(first.all.slice(0, met - 1)).toEqual(second.all.slice(0, met - 1))
    expect(second.all.slice(0, met).join(' ')).toMatch(/Qe7$/)
  })
})

describe('your progress', () => {
  const key = (id: string) => lineKey(EVANS.id, id)
  it('goes on with the first line you don’t know', () => {
    expect(courseState(undefined, EVANS)).toMatchObject({ begun: false, known: 0, total: lines.length, next: lines[0].id })
    expect(courseState({ [key(lines[0].id)]: 2, [key(lines[1].id)]: 1 }, EVANS)).toMatchObject({ begun: true, known: 1, next: lines[1].id })
    expect(nextUnknown({ [key(lines[1].id)]: 2 }, EVANS, lines[0].id)).toBe(lines[2].id)
    expect(nextUnknown(Object.fromEntries(lines.map((l) => [key(l.id), 2 as const])), EVANS, lines[0].id)).toBeUndefined()
  })

  it('is kept, and both devices’ come together', () => {
    const a = parseProgress({ openings: { 'evans-gambit/castle': 1, 'evans-gambit/quiet': 2, junk: 7 } })
    expect(a.openings).toEqual({ 'evans-gambit/castle': 1, 'evans-gambit/quiet': 2 })
    const b = parseProgress({ openings: { 'evans-gambit/castle': 2 } })
    expect(mergePuzzles(a, b).openings).toEqual({ 'evans-gambit/castle': 2, 'evans-gambit/quiet': 2 })
    expect(mergePuzzles(a, parseProgress({})).openings).toEqual(a.openings)
    expect(parseProgress({}).openings).toBeUndefined()
  })
})
