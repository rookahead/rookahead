import type { Api } from '@lichess-org/chessground/api'

/**
 * Chessground keeps where its board is, to tell which square is under a finger, and looks again only when something
 * scrolls, or the window or the board changes size. A board that's moved without either (more engine lines over it, the
 * app's status bar taking its room, another layout) had touches landing a square away. So it looks again as each one
 * begins, before Chessground hears of it.
 */
export function freshBounds(board: HTMLElement, api: Api): () => void {
  const look = () => api.state.dom.bounds.clear()
  const events = ['touchstart', 'mousedown'] as const
  for (const e of events) board.addEventListener(e, look, { capture: true, passive: true })
  return () => {
    for (const e of events) board.removeEventListener(e, look, { capture: true })
  }
}
