import { useEffect } from 'react'

// The screen stays on at a board: thinking for ten minutes isn't being away. A game with a clock holds it until it's over,
// and a bootcamp while you're in it; a game without one, a wait for an opponent, a puzzle, the analysis board and a game
// you're watching, until it's been left alone for a while. Every other page, for a couple of minutes (App.tsx).

/** Left alone: this long without a touch (or, watching a game, a move). */
export const LEFT_ALONE_MS = 15 * 60_000
/** The same on a page without a board. */
export const PAGE_ALONE_MS = 2 * 60_000

/** Keeps the screen on until the function it returns is called. */
export function keepAwake(): () => void {
  let lock: { release: () => Promise<void> } | undefined
  let done = false
  // A browser takes it back whenever the page is hidden, so it's asked for again on the way back.
  const ask = () => {
    if (document.visibilityState !== 'visible') return
    void navigator.wakeLock?.request('screen').then(
      (l) => {
        if (done) return void l.release()
        void lock?.release()
        lock = l
      },
      () => {}, // Not allowed (a low battery, say): the screen just follows its own timeout.
    )
  }
  ask()
  document.addEventListener('visibilitychange', ask)
  return () => {
    done = true
    document.removeEventListener('visibilitychange', ask)
    void lock?.release()
  }
}

const USED = ['pointerdown', 'keydown', 'visibilitychange']

/** The same, but only until `limit` ms have passed without a touch or a key; the next one starts it again. */
export function keepAwakeInUse(limit: number): () => void {
  let release: (() => void) | null = null
  let timer: ReturnType<typeof setTimeout>
  const used = () => {
    release ??= keepAwake()
    clearTimeout(timer)
    timer = setTimeout(() => {
      release?.()
      release = null
    }, limit)
  }
  used()
  USED.forEach((e) => document.addEventListener(e, used, { capture: true, passive: true }))
  return () => {
    clearTimeout(timer)
    USED.forEach((e) => document.removeEventListener(e, used, { capture: true }))
    release?.()
  }
}

/**
 * Keeps the screen on while `on`, for as long as that takes or, given a `limit`, until it's left alone that long. A change
 * in `news` counts as a touch.
 */
export function useAwake(on: boolean, limit?: number, news?: number): void {
  useEffect(() => {
    if (on) return limit ? keepAwakeInUse(limit) : keepAwake()
  }, [on, limit, news])
}
