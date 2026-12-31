import { useEffect, useRef, useState } from 'react'
import { DailyIcon } from '../../components/HomeWidgets'
import { closeWindow, WindowDialog } from '../../components/WindowDialog'
import { dayDate } from '../../lib/puzzles'

/** The mated king has fallen by then. */
const WAIT_MS = 1700

/**
 * Once you've solved it, when the board has had its moment: well done, and the way to send it to a friend. A new level
 * shows first (LevelUp.tsx), and it doesn't come over something you've opened meanwhile.
 */
export function DailyCongrats({ day, onShare, onClose }: { day: number; onShare: () => void; onClose: () => void }) {
  const [shown, setShown] = useState(false)
  const body = useRef<HTMLDivElement>(null)
  const share = useRef(false)
  useEffect(() => {
    if (shown) return
    let t: ReturnType<typeof setTimeout>
    const look = () => {
      if ('levelUp' in document.documentElement.dataset) t = setTimeout(look, 300)
      else if (document.querySelector('dialog[open], .dt-over')) onClose()
      else setShown(true)
    }
    t = setTimeout(look, WAIT_MS)
    return () => clearTimeout(t)
  }, [shown, onClose])
  // (Not on its ✕, where a window puts it.)
  useEffect(() => {
    if (shown) body.current?.focus()
  }, [shown])
  if (!shown) return null
  const close = () => closeWindow(body.current!.closest('dialog'))
  return (
    <WindowDialog
      title="Well done!"
      className="dp-congrats"
      onClose={() => {
        onClose()
        if (share.current) onShare()
      }}
    >
      <div ref={body} tabIndex={-1}>
        <DailyIcon done date={dayDate(day).getUTCDate()} />
        <h3>Well done!</h3>
        <p>Think your friends can solve it too?</p>
        <button
          className="btn accent-btn"
          onClick={() => {
            share.current = true
            close()
          }}
        >
          Share
        </button>
        <button className="btn line-btn" onClick={close}>
          Close
        </button>
      </div>
    </WindowDialog>
  )
}
