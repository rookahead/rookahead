import { Fragment, useEffect, useState } from 'react'
import { unseenCount, useFriends } from '../lib/friends'
import { PHONE_TABS, PLAY, PLAY_AT, PLAY_BOX, tabFor } from '../lib/nav'
import type { Route } from '../lib/router'
import type { NotifyKind } from '../lib/settings'
import { Link } from './Link'

/** An icon cut to what's drawn of it: its height is the drawing's. */
const TabIcon = ({ icon, box }: { icon: string; box: string }) => (
  <svg viewBox={box} aria-hidden>
    <path fillRule="evenodd" d={icon} />
  </svg>
)

/**
 * Phone navigation: five across the foot of the screen, each its icon over its name, with Play a blue tile in the
 * middle; the tab you're on is bright, as you touch it. More opens the rest of the app (pages/More.tsx).
 */
export function TabBar({ route, notifyOff }: { route: Route; /** What you've turned off in the bell. */ notifyOff: NotifyKind[] }) {
  const unseen = unseenCount(useFriends(), notifyOff)
  const at = tabFor(route)
  // A tab lights up at the touch, not when its page has opened, so a page that takes a moment still answers at once.
  const [pressed, setPressed] = useState<string | null>(null)
  useEffect(() => {
    setPressed(null)
  }, [route])
  return (
    <nav className="tabbar" aria-label="Main">
      <div className="tabbar-tabs">
        {PHONE_TABS.map((tab, i) => (
          <Fragment key={tab.id}>
            {i === PLAY_AT && (
              <Link
                to={PLAY.path!}
                className="tab-play"
                aria-current={route === 'play' ? 'page' : undefined}
                onPointerDown={() => setPressed(PLAY.id)}
                onPointerUp={() => route === 'play' && setPressed(null)}
                onPointerCancel={() => setPressed(null)}
              >
                <span className="tab-icon">
                  <TabIcon icon={PLAY.icon} box={PLAY_BOX} />
                </span>
                <span className="tab-label">{PLAY.label}</span>
              </Link>
            )}
            <Link
              to={tab.path}
              className={`tab-item ${(pressed ?? at) === tab.id ? 'active' : ''}`}
              aria-current={at === tab.id ? 'page' : undefined}
              onPointerDown={() => setPressed(tab.id)}
              // The tab you're already on has no page to wait for.
              onPointerUp={() => at === tab.id && setPressed(null)}
              onPointerCancel={() => setPressed(null)}
            >
              <span className="tab-icon">
                {tab.id === 'more' && unseen > 0 && <span className="unseen-dot" aria-label={`${unseen} new`} />}
                <TabIcon icon={tab.icon} box={tab.box} />
              </span>
              <span className="tab-label">{tab.label}</span>
            </Link>
          </Fragment>
        ))}
      </div>
    </nav>
  )
}
