import { useCallback, useEffect, useId, useRef, useState, type FocusEvent, type ReactNode } from 'react'
import { useAccount } from '../lib/account'
import { DISCORD, NAV_ITEMS, type NavItem } from '../lib/nav'
import type { Route } from '../lib/router'
import type { Settings } from '../lib/settings'
import { logUse } from '../lib/usage'
import { FriendsButton } from './Friends'
import { Link } from './Link'
import { MessagesButton } from './Messages'
import { BellButton } from './Notifications'
import { useReviewBadge } from '../lib/reviewBadge'
import { RookLogo } from './RookLogo'
import { SettingsMenu } from './SettingsMenu'
import { Gear } from './UserCard'
import { StackedWordmark } from './Wordmark'
import { PlayerSearch } from './PlayerSearch'
import { DISCORD_URL } from '../lib/links'

const HEART = 'M12 20s-7-4.4-8.9-8.8C1.7 8 3.6 4.5 7 4.5c2 0 3.5 1.1 5 2.8 1.5-1.7 3-2.8 5-2.8 3.4 0 5.3 3.5 3.9 6.7C19 15.6 12 20 12 20z'

/** Discord's own mark. */
export const DISCORD_MARK = (
  <svg viewBox="0 0 24 24" aria-hidden>
    <path d={DISCORD} />
  </svg>
)

interface ToolsProps {
  rail: boolean
  onToggleRail: () => void
  settings: Settings
  onChange: (patch: Partial<Settings>) => void
  settingsOpen: boolean
  onSettings: () => void
}

/**
 * The user card's row (UserCard, tools): Friends, Messages, the bell and Settings, which opens a menu. A guest has no
 * messages, and Discord in their place.
 */
export function SidebarTools({ rail, onToggleRail, settings, onChange, settingsOpen, onSettings }: ToolsProps) {
  const guest = useAccount().status === 'guest'
  const [menuAt, setMenuAt] = useState<HTMLElement | null>(null)
  const closeMenu = useCallback(() => setMenuAt(null), [])
  const { notifyOff } = settings
  return (
    <div className="user-card-tools">
      <FriendsButton notifyOff={notifyOff} />
      {guest ? (
        <a className="icon-btn solid community-btn" href={DISCORD_URL} target="_blank" rel="noopener noreferrer" aria-label="Discord" title="Discord">
          {DISCORD_MARK}
        </a>
      ) : (
        <MessagesButton notifyOff={notifyOff} />
      )}
      <BellButton notifyOff={notifyOff} />
      <button
        className={`icon-btn solid settings-btn ${settingsOpen || menuAt ? 'active' : ''}`}
        onClick={(e) => {
          const at = e.currentTarget
          setMenuAt((open) => (open ? null : at))
        }}
        aria-haspopup="menu"
        aria-expanded={Boolean(menuAt)}
        aria-label="Settings"
        title="Settings"
      >
        <Gear />
      </button>
      {menuAt && <SettingsMenu anchor={menuAt} rail={rail} onToggleRail={onToggleRail} settings={settings} onChange={onChange} onAll={onSettings} onClose={closeMenu} />}
    </div>
  )
}

interface Props {
  route: Route
  /** Icons only; the full sidebar is the default. */
  rail: boolean
  /** The user card. */
  footer: ReactNode
  /** Game review was clicked: true when it was handled here (Load a game opened) instead of going there. */
  onGameReview?: () => boolean
}

/** A section's icon: solid, the same on its own page and off it. */
export function NavItemIcon({ item }: { item: Pick<NavItem, 'icon' | 'grid' | 'cuts'> }) {
  const g = item.grid ?? 24
  // (useId's colons don't belong in a url(#…).)
  const mask = `cut-${useId().replace(/[^\w-]/g, '')}`
  return (
    <svg viewBox={`0 0 ${g} ${g}`} aria-hidden>
      {item.cuts && (
        <mask id={mask} maskUnits="userSpaceOnUse" x={-2} y={-2} width={g + 4} height={g + 4}>
          <rect x={-2} y={-2} width={g + 4} height={g + 4} fill="#fff" stroke="none" />
          {item.cuts.map((c) =>
            c.width ? <path key={c.d} d={c.d} fill="none" stroke="#000" strokeWidth={c.width} strokeLinecap="round" /> : <path key={c.d} d={c.d} fill="#000" stroke="none" />,
          )}
        </mask>
      )}
      <path className="icon-solid" fillRule="evenodd" d={item.icon} mask={item.cuts ? `url(#${mask})` : undefined} />
    </svg>
  )
}

/**
 * Desktop navigation: a floating panel, full window height, with the logo at the top
 * and the user card at the bottom. Collapsing (in its Settings menu) folds it to a rail of icons at once: the icons, logo and avatar keep their places
 * while the words fade. The logo is the way Home in both.
 */
export function Sidebar({ route, rail, footer, onGameReview }: Props) {
  const toReview = useReviewBadge()
  // An item's own pages, beside it while it's pointed at (or focused). A moment's wait before it opens (passing over
  // on the way down doesn't flash it) and before it closes (time to cross the gap into it).
  const side = useRef<HTMLElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  /** When the one showing came: a click just after pointing opened it is meant to open it, not to close it. */
  const shownAt = useRef(0)
  const [menu, setMenu] = useState<{ item: NavItem; top: number; left: number } | null>(null)
  const place = (item: NavItem, el: HTMLElement) => {
    // Showing one: a close still waiting (from the item just left) doesn't take it away.
    clearTimeout(timer.current)
    const at = el.getBoundingClientRect()
    if (menu?.item.id !== item.id) shownAt.current = performance.now()
    setMenu({ item, top: at.top - 8, left: (side.current?.getBoundingClientRect().right ?? at.right) + 10 })
  }
  const openSoon = (item: NavItem, el: HTMLElement) => {
    clearTimeout(timer.current)
    if (!item.menu || (item.inPlace && !rail)) return setMenu(null)
    // Already open on another item: move over at once.
    if (menu) return place(item, el)
    timer.current = setTimeout(() => place(item, el), 250)
  }
  const keep = () => clearTimeout(timer.current)
  const closeSoon = () => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setMenu(null), 220)
  }
  /** More, open in place. It stays as you left it while you go from page to page. */
  const [open, setOpen] = useState(false)
  const pick = (path: string) => {
    if (path === '/help') logUse('help', 'card')
    setMenu(null)
  }
  useEffect(() => () => clearTimeout(timer.current), [])
  // Gone once you've gone somewhere, or press Escape.
  useEffect(() => {
    setMenu(null)
  }, [route])
  // Gone too on a click anywhere else, or when the window loses focus: it must never stay up on its own.
  useEffect(() => {
    if (!menu) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(null)
    const onDown = (e: PointerEvent) => {
      const at = e.target as Element | null
      if (!at?.closest('.side-menu, .sidebar-item')) setMenu(null)
    }
    const onBlur = () => setMenu(null)
    window.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown)
      window.removeEventListener('blur', onBlur)
    }
  }, [menu])

  return (
    <aside ref={side} className={`sidebar ${rail ? 'rail' : ''}`} aria-label="Sidebar">
      <div className="sidebar-head">
        <Link to="/" className="sidebar-brand" aria-label="Rookahead home" title="Home">
          <RookLogo />
          <StackedWordmark className="sidebar-wordmark" />
        </Link>
      </div>
      <nav className="sidebar-nav" aria-label="Main">
        {NAV_ITEMS.map((item) => {
          const icon = <NavItemIcon item={item} />
          const here = route === item.id || Boolean(item.also?.includes(route))
          return item.path ? (
            <Link
              key={item.id}
              to={item.path}
              className={`sidebar-item ${here ? 'active' : ''} ${item.id === 'analysis' ? 'review-item' : ''}`}
              aria-current={here ? 'page' : undefined}
              title={rail && !item.menu ? item.label : undefined}
              aria-haspopup={item.menu ? 'menu' : undefined}
              aria-expanded={item.menu ? menu?.item.id === item.id : undefined}
              onMouseEnter={(e) => openSoon(item, e.currentTarget)}
              onMouseLeave={closeSoon}
              // From the keyboard only: a link keeps focus after it's clicked, and gets it again when you come back
              // to the window, which would open the menu with the pointer nowhere near it.
              onFocus={(e) => item.menu && e.currentTarget.matches(':focus-visible') && place(item, e.currentTarget)}
              onBlur={(e) => !e.relatedTarget?.closest?.('.side-menu') && closeSoon()}
              // Game review asks first: it may open Load a game here instead of going there.
              onClick={(e) => {
                // Going there: its shortcuts aren't needed.
                clearTimeout(timer.current)
                setMenu(null)
                if (item.id === 'analysis' && onGameReview && onGameReview()) e.preventDefault()
              }}
            >
              {icon}
              <span className="sidebar-label">{item.label}</span>
              {/* Game review: this week's games waiting for a review. */}
              {item.id === 'analysis' && toReview > 0 && (
                <span className="side-badge" aria-label={`${toReview} ${toReview === 1 ? 'game' : 'games'} to review`}>
                  {toReview > 99 ? '99+' : toReview}
                </span>
              )}
            </Link>
          ) : item.menu && item.inPlace && !rail ? (
            // More: a click opens it under its own row, a cross for its icon, and another closes it. Lit for a page it holds only while it's shut: open, that page's row is.
            <div key={item.id} className={`side-drop ${open ? 'open' : ''}`}>
              <button className={`sidebar-item ${here && !open ? 'active' : ''}`} aria-expanded={open} aria-controls="side-drop" onMouseEnter={() => setMenu(null)} onClick={() => setOpen(!open)}>
                {open ? (
                  <svg viewBox="0 0 24 24" aria-hidden>
                    <path d="M5.5 5.5l13 13M18.5 5.5l-13 13" strokeWidth={2.4} />
                  </svg>
                ) : (
                  icon
                )}
                <span className="sidebar-label">{item.label}</span>
                <svg className="side-drop-chevron" viewBox="0 0 24 24" aria-hidden>
                  <path d="M6 9.5l6 6 6-6" />
                </svg>
              </button>
              <div id="side-drop" className="side-drop-fold" inert={!open}>
                <div className="side-drop-rows">
                  <div className="side-drop-panel">
                    {item.menu.map((m) => {
                      const away = m.path.startsWith('http')
                      const words = (
                        <>
                          {m.label}
                          <svg viewBox="0 0 24 24" aria-hidden>
                            <path d={away ? 'M7 17L17 7M8.5 7H17v8.5' : 'M9 5l7 7-7 7'} />
                          </svg>
                        </>
                      )
                      const on = m.path === `/${route}`
                      return m.outside ? (
                        <a key={m.label} href={m.path} {...(away ? { target: '_blank', rel: 'noopener noreferrer' } : {})} className="side-drop-item">
                          {words}
                        </a>
                      ) : (
                        <Link key={m.label} to={m.path} className={`side-drop-item ${on ? 'active' : ''}`} aria-current={on ? 'page' : undefined} onClick={() => pick(m.path)}>
                          {words}
                        </Link>
                      )
                    })}
                  </div>
                </div>
              </div>
            </div>
          ) : item.menu ? (
            // No page of its own (Community, Study, and More on the rail): a click opens its menu at once, as pointing at it does after a moment.
            <button
              key={item.id}
              className={`sidebar-item ${here ? 'active' : ''}`}
              title={rail ? item.label : undefined}
              aria-haspopup="menu"
              aria-expanded={menu?.item.id === item.id}
              onMouseEnter={(e) => openSoon(item, e.currentTarget)}
              onMouseLeave={closeSoon}
              onClick={(e) => (menu?.item.id === item.id && performance.now() - shownAt.current > 500 ? setMenu(null) : place(item, e.currentTarget))}
              onBlur={(e) => !e.relatedTarget?.closest?.('.side-menu') && closeSoon()}
            >
              {icon}
              <span className="sidebar-label">{item.label}</span>
            </button>
          ) : (
            <span key={item.id} className="sidebar-item soon" aria-disabled="true" title={`${item.label}: coming soon`}>
              {icon}
              <span className="sidebar-label">{item.label}</span>
              <span className="soon-tag">Soon</span>
            </span>
          )
        })}
      </nav>
      {menu?.item.menu && (
        // Fixed, so the sidebar's own clipping doesn't cut it off.
        <div className="side-menu" role="menu" aria-label={menu.item.label} style={{ top: menu.top, left: menu.left }} onMouseEnter={keep} onMouseLeave={closeSoon}>
          {menu.item.menu.map((m) => {
            const words = (
              <>
                <NavItemIcon item={m.solid} />
                <span className="side-menu-label">{m.label}</span>
              </>
            )
            const leave = (e: FocusEvent<HTMLElement>) => !e.currentTarget.parentElement?.contains(e.relatedTarget) && setMenu(null)
            return m.outside ? (
              // Another site's in a tab of its own.
              <a key={m.label} href={m.path} {...(m.path.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})} role="menuitem" className="side-menu-item" onBlur={leave}>
                {words}
              </a>
            ) : (
              <Link key={m.label} to={m.path} role="menuitem" className="side-menu-item" onClick={() => pick(m.path)} onBlur={leave}>
                {words}
              </Link>
            )
          })}
        </div>
      )}
      <div className="sidebar-foot">
        {/* Support: the donate page, outside the app, so a plain link. In the heart's pink. */}
        <a className="sidebar-support" href="/donate" title={rail ? 'Support Rookahead' : undefined}>
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d={HEART} />
          </svg>
          <span className="sidebar-label">Support</span>
        </a>
        <PlayerSearch />
        {footer}
      </div>
    </aside>
  )
}
