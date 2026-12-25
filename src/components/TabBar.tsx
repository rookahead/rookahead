import { useEffect, useState, type CSSProperties } from 'react'
import { useAccount } from '../lib/account'
import { unseenCount, useFriends } from '../lib/friends'
import { PHONE_ACTIONS, PHONE_TABS } from '../lib/nav'
import type { Route } from '../lib/router'
import type { NotifyKind } from '../lib/settings'
import { Link } from './Link'
import { NavItemIcon } from './Sidebar'
import { AvatarFace } from './UserCard'

/**
 * Phone navigation: the tabs in one frosted pill floating over the foot of the page, as the board pages' dock, each its
 * icon over its name; the tab you're on is lit by a pill that glides to it. The page's main thing to do is a blue pill
 * over it at the right. Your photo, when you've uploaded one, is the You tab's icon.
 */
export function TabBar({ route, notifyOff }: { route: Route; /** What you've turned off in the bell. */ notifyOff: NotifyKind[] }) {
  const { account, avatarUrl } = useAccount()
  const unseen = unseenCount(useFriends(), notifyOff)
  // A tab lights up at the touch, not when its page has opened, so a page that takes a moment still answers at once.
  const [pressed, setPressed] = useState<string | null>(null)
  useEffect(() => {
    setPressed(null)
  }, [route])
  // Load a game isn't for a rating's stats, and My games has its own way to add one.
  const action = route === 'games' && /(\/stats|\/coach|games)\/?$/.test(location.pathname) ? undefined : PHONE_ACTIONS[route]
  const lit = PHONE_TABS.findIndex((tab) => (pressed ? pressed === tab.id : tab.routes.includes(route)))
  return (
    <nav className="tabbar" aria-label="Main">
      {/* The page's main button, over the tabs at the right, so it stays put when pages slide. */}
      {action && (
        <div className="tabbar-acts">
          {action.to ? (
            <Link to={action.to} className="tabbar-play">
              <NavItemIcon item={action.icon} />
              {action.label}
            </Link>
          ) : (
            action.event && (
              <button className="tabbar-play" onClick={() => window.dispatchEvent(new Event(action.event!))}>
                <NavItemIcon item={action.icon} />
                {action.label}
              </button>
            )
          )}
        </div>
      )}
      <div className="tabbar-tabs">
        {lit >= 0 && <span className="tabbar-glide" style={{ '--at': lit } as CSSProperties} aria-hidden />}
        {PHONE_TABS.map((tab, i) => {
          const on = i === lit
          const photo = tab.id === 'you' && avatarUrl
          return (
            <Link
              key={tab.id}
              to={tab.path}
              className={`tab-item ${on ? 'active' : ''}`}
              aria-current={tab.routes.includes(route) ? 'page' : undefined}
              onPointerDown={() => setPressed(tab.id)}
              // The tab you're already on has no page to wait for.
              onPointerUp={() => tab.routes.includes(route) && setPressed(null)}
              onPointerCancel={() => setPressed(null)}
            >
              <span className="tab-icon">
                {tab.id === 'you' && unseen > 0 && <span className="unseen-dot" aria-label={`${unseen} new`} />}
                {photo ? (
                  <span className="tab-photo">
                    <AvatarFace account={account} />
                  </span>
                ) : (
                  <NavItemIcon item={tab} />
                )}
              </span>
              <span className="tab-label">{tab.label}</span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
