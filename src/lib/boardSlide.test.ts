import type { Api } from '@lichess-org/chessground/api'
import { describe, expect, it, vi } from 'vitest'
import { slideOf, slideTime, smoothSlides } from './boardSlide'

describe('slideTime', () => {
  it('is the setting’s own time outside a game', () => {
    expect((['none', 'fast', 'normal', 'slow'] as const).map((a) => slideTime(a))).toEqual([0, 120, 250, 500])
  })
  it('goes by how long a game lasts', () => {
    const at = (base: number, increment = 0) => slideTime('normal', { base, increment })
    expect([at(30), at(60), at(120, 1), at(180), at(180, 2), at(300), at(600), at(1800, 20)]).toEqual([0, 0, 83, 100, 167, 200, 300, 300])
    expect(slideTime('normal', null)).toBe(300)
    expect(slideTime('none', null)).toBe(0)
  })
  it('is quick in Sprint', () => {
    expect((['none', 'fast', 'normal', 'slow'] as const).map((a) => slideTime(a, 'sprint'))).toEqual([0, 70, 70, 120])
  })
})

it('slides the way the board is turned', () => {
  // g1 to f3 comes from a file to the right and two ranks down.
  expect(slideOf([1, -2], 'white').map((k) => k.translate)).toEqual(['100% 200%', '50% 100%', '0% 0%'])
  expect(slideOf([1, -2], 'black')[0].translate).toBe('-100% -200%')
})

describe('smoothSlides', () => {
  const board = () => {
    let start = () => {}
    const motion = { cancel: vi.fn(), startTime: 400, ready: new Promise<void>((done) => (start = done)) }
    const piece = { cgKey: 'f3', cgDragging: false, animate: vi.fn((..._: unknown[]) => motion) }
    const taken = { cgKey: 'f3', cgFading: true, animate: vi.fn() }
    const state = { orientation: 'white', animation: {} as { current?: unknown }, dom: { redrawNow: vi.fn(), elements: { board: { querySelectorAll: () => [taken, piece] } } } }
    const slides = smoothSlides({ state } as unknown as Api)
    const go = () => {
      const now = { start: 100, frequency: 1 / 250, plan: { anims: new Map([['f3', [1, -2, 1, -2]]]), fadings: new Map() } }
      state.animation.current = now
      state.dom.redrawNow()
      return now
    }
    return { state, slides, piece, taken, motion, go, start: () => start() }
  }
  it('puts the piece on its square and lets the browser slide it, once', () => {
    const { state, slides, piece, taken, go } = board()
    const now = go()
    state.dom.redrawNow()
    expect(now.plan.anims.get('f3')).toEqual([0, 0, 0, 0])
    expect(slides.ways().get('f3' as never)).toEqual([1, -2, 1, -2])
    expect(piece.animate).toHaveBeenCalledTimes(1)
    expect(piece.animate.mock.calls[0][1]).toBe(250)
    expect(taken.animate).not.toHaveBeenCalled()
  })
  it('ends the slide with the browser’s, however late that starts', async () => {
    const { go, start } = board()
    const now = go()
    expect(now.frequency).toBe(0)
    start()
    await Promise.resolve()
    await Promise.resolve()
    expect(now).toMatchObject({ start: 400, frequency: 1 / 250 })
  })
  it('lets go of a piece that’s picked up, or whose slide is called off', () => {
    const a = board()
    a.go()
    a.piece.cgDragging = true
    a.state.dom.redrawNow()
    expect(a.motion.cancel).toHaveBeenCalled()
    const b = board()
    b.go()
    b.state.animation.current = undefined
    b.state.dom.redrawNow()
    expect(b.motion.cancel).toHaveBeenCalled()
  })
})
