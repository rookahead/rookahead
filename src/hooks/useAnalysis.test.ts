import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AnalysisResult, AnalyzeRequest, StockfishEngine } from '../engine/Engine'
import { mainline, treeFromPgn } from '../lib/tree'
import { depthOfReview, extraReviewEngines, reviewDoneAt, searchGame, timeLeft, type PositionEval } from './useAnalysis'

const at = (depth: number, pv = ['e2e4']): PositionEval => ({ score: { type: 'cp', value: 0 }, bestMove: pv[0] ?? null, pv, depth })

describe('depthOfReview', () => {
  it('is the depth most positions reached, not one cut short by the node cap', () => {
    expect(depthOfReview({ a: at(16), b: at(16), c: at(14), d: at(16) })).toBe(16)
  })

  it('ignores game-over positions, which have no search behind them', () => {
    expect(depthOfReview({ a: at(12), b: at(20, []), c: at(20, []) })).toBe(12)
  })

  it('ignores a depth no review runs at: saved reviews could carry the cloud’s for every position', () => {
    expect(depthOfReview({ a: at(75), b: at(75) })).toBeNull()
    expect(depthOfReview({ a: at(55, ['e2e4']), b: at(16), c: at(16) })).toBe(16)
  })

  it('is null with nothing reviewed', () => {
    expect(depthOfReview({})).toBeNull()
  })
})

describe('searchGame', () => {
  const line = mainline(treeFromPgn('1. e4 e5').tree)
  const result = (fen: string, depth: number, cutShort?: boolean): AnalysisResult => ({
    fen,
    depth,
    bestMove: 'e2e4',
    cutShort,
    lines: [{ multipv: 1, depth, score: { type: 'cp', value: depth }, pv: ['e2e4'] }],
  })
  const engine = (analyze: (r: AnalyzeRequest) => AnalysisResult) => ({ ready: Promise.resolve(), analyze: async (r: AnalyzeRequest) => analyze(r) }) as unknown as StockfishEngine
  const options = { depth: 16, cloud: false, signal: new AbortController().signal, live: () => true }

  it('searches again when the watchdog cut a search short: a shallow result would change the verdict', async () => {
    const asked = new Map<string, number>()
    const evals = await searchGame(
      line,
      [
        engine(({ fen }) => {
          asked.set(fen, (asked.get(fen) ?? 0) + 1)
          return asked.get(fen) === 1 ? result(fen, 7, true) : result(fen, 16)
        }),
      ],
      options,
      () => {},
    )
    expect(Object.values(evals!).map((e) => e.depth)).toEqual(line.map(() => 16))
  })

  it('leaves a position out rather than keep a search that never finished', async () => {
    const evals = await searchGame(line, [engine(({ fen }) => result(fen, 7, true))], options, () => {})
    expect(Object.keys(evals!)).toEqual([])
  })
})

describe('how many extra engines a review starts', () => {
  afterEach(() => vi.unstubAllGlobals())

  function device(hardwareConcurrency: number, { deviceMemory, touch = false }: { deviceMemory?: number; touch?: boolean } = {}) {
    vi.stubGlobal('navigator', { hardwareConcurrency, deviceMemory })
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: touch && query === '(pointer: coarse)' }))
  }

  it('fills two thirds of a desktop with Lite engines, which are small', () => {
    device(12) // Firefox doesn't report its memory.
    expect(extraReviewEngines('lite')).toBe(7)
  })

  it('stops at eight engines, however many cores there are', () => {
    device(32)
    expect(extraReviewEngines('lite')).toBe(7)
  })

  it('keeps to two for the Full engine, about 600 MB each', () => {
    device(12)
    expect(extraReviewEngines('full')).toBe(2)
  })

  it('keeps to two for a batch, whose threaded engines reserve 2 GB each', () => {
    device(12)
    expect(extraReviewEngines()).toBe(2)
  })

  it('keeps to two on a phone, whatever it reports', () => {
    device(8, { deviceMemory: 8, touch: true })
    expect(extraReviewEngines('lite')).toBe(2)
  })

  it('starts none where memory is short', () => {
    device(8, { deviceMemory: 2 })
    expect(extraReviewEngines('lite')).toBe(0)
  })
})

describe('a review’s time left', () => {
  const doneAt = (state: Omit<Parameters<typeof reviewDoneAt>[0], 'total' | 'began'>) => reviewDoneAt({ total: 60, began: 1000, ...state })

  it('waits until there is enough to go by', () => {
    expect(reviewDoneAt({ progress: 0, total: 60 })).toBeNull()
    expect(doneAt({ progress: 4, at: 3000 })).toBeNull()
  })

  it('leaves room for the double-checks during the first pass', () => {
    // 15 of 60 in 5 s: a 20 s pass and about 40 s of double-checks.
    expect(doneAt({ progress: 15, at: 6000 })).toBe(61000)
    expect(doneAt({ progress: 60, at: 21000 })).toBe(61000)
  })

  it('goes by the double-checks once a few are done', () => {
    const checking = (done: number, at: number) => ({ progress: 60, at: 21000, checking: { done, total: 14, since: 21000, at } })
    // The first ones are the slowest: not gone by yet.
    expect(doneAt(checking(1, 29000))).toBe(61000)
    // 10 of 14 done in 30 s: 3 s each, 4 left.
    expect(doneAt(checking(10, 51000))).toBe(63000)
  })

  it('says it roughly, with no number near the end or past it', () => {
    expect(timeLeft(200_000)).toBe('About 3 minutes left.')
    expect(timeLeft(60_000)).toBe('About a minute left.')
    expect(timeLeft(32_000)).toBe('About 40 seconds left.')
    expect(timeLeft(9000)).toBe('Almost done.')
    expect(timeLeft(-6000)).toBe('Still on a tricky position.')
  })
})
