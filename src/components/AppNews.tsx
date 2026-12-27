import { useEffect, useRef, useState } from 'react'
import { useAccount } from '../lib/account'
import { appNewsDue, toldAppNews } from '../lib/appNews'
import { useMyBadges } from '../lib/badges'
import { logUse } from '../lib/usage'
import { Sheet } from './Sheet'
import { TestAppSteps } from './TestApp'

/** How long Home has been there first. */
const WAIT_MS = 1200

/** Home on an Android phone: that there's an app, told once, and the steps to get it. */
export function AppNews({ active }: { /** Home is on screen, with its games in. */ active: boolean }) {
  const { status } = useAccount()
  const mine = useMyBadges()
  const [show, setShow] = useState<'news' | 'steps' | null>(null)
  const guest = status === 'guest'
  // Your badges say if you've had the app, so it waits for them.
  const ready = active && show === null && (guest || (status === 'signed-in' && mine !== null))

  useEffect(() => {
    if (!ready || !appNewsDue(mine)) return
    let timer: ReturnType<typeof setTimeout>
    // Only where it's seen, not in a tab behind others, and not over another window.
    const wait = () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        if (document.hidden) return
        if (document.querySelector('dialog[open]')) return wait()
        toldAppNews()
        logUse('help', 'saw-news')
        setShow('news')
      }, WAIT_MS)
    }
    wait()
    document.addEventListener('visibilitychange', wait)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', wait)
    }
  }, [ready, mine])

  // It came by itself: no button is lit until a key is pressed.
  const words = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (show === 'news') words.current?.focus({ preventScroll: true })
  }, [show])

  if (show === 'steps') return <TestAppSteps onClose={() => setShow(null)} />
  if (show !== 'news') return null
  return (
    <Sheet bottom title="Rookahead is getting an app" onClose={() => setShow((now) => (now === 'news' ? null : now))}>
      <div className="app-news-pic" aria-hidden />
      <div ref={words} className="app-news" tabIndex={-1}>
        <p>You’re already using Rookahead on your phone. Would you help us bring it to Google Play?</p>
        <p>The website stays.{!guest && ' In the app, just sign in, and your games and puzzles are waiting for you.'}</p>
        <button
          className="btn accent-btn"
          onClick={() => {
            logUse('help', 'tap-news')
            setShow('steps')
          }}
        >
          Get the app
        </button>
        <button
          className="app-news-no"
          onClick={(e) => {
            logUse('help', 'shut-news')
            e.currentTarget.closest('dialog')?.close()
          }}
        >
          Not now
        </button>
      </div>
    </Sheet>
  )
}
