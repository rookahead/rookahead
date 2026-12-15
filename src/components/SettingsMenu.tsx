import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { logOut, useAccount } from '../lib/account'
import { openFeedback } from '../lib/feedback'
import { logOutWarnings } from '../lib/logOutWarnings'
import type { Settings } from '../lib/settings'
import { Gear } from './UserCard'

interface Props {
  /** The button that opened it, in the sidebar's row. */
  anchor: HTMLElement
  rail: boolean
  onToggleRail: () => void
  settings: Settings
  onChange: (patch: Partial<Settings>) => void
  /** The Settings page. */
  onAll: () => void
  onClose: () => void
}

const LOG_OUT = 'M9 4H5v16h4M14 8l4 4-4 4M18 12H9'
const SUN = 'M12 3v2M12 19v2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M3 12h2M19 12h2M5.6 18.4 7 17M17 7l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z'
const MOON = 'M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z'
const FEEDBACK = 'M5 4.5h14A1.5 1.5 0 0 1 20.5 6v9a1.5 1.5 0 0 1-1.5 1.5h-7l-4.5 3.5v-3.5H5A1.5 1.5 0 0 1 3.5 15V6A1.5 1.5 0 0 1 5 4.5zM8 9h8M8 12h5'
const PANEL = 'M5.5 5h13A1.5 1.5 0 0 1 20 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5v-11A1.5 1.5 0 0 1 5.5 5zM9.5 5v14'

const icon = (d: string) => (
  <svg viewBox="0 0 24 24" aria-hidden>
    <path d={d} />
  </svg>
)

/** The sidebar's Settings: the theme, folding the sidebar, the way to the rest of them, feedback, and out. Drawn over the page,
 *  so the sidebar (which scrolls, and so clips) can't cut it off. */
export function SettingsMenu({ anchor, rail, onToggleRail, settings, onChange, onAll, onClose }: Props) {
  const signedIn = useAccount().status === 'signed-in'
  const systemLight = useMediaQuery('(prefers-color-scheme: light)')
  const root = useRef<HTMLDivElement>(null)
  const [confirming, setConfirming] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  // The button is already on screen (it was just clicked), so it can be measured here. A resize closes the menu.
  // Against the row's own edge, as the bell's window, and on whole pixels: half a pixel blurs the icons.
  const row = (anchor.parentElement ?? anchor).getBoundingClientRect()
  const style: CSSProperties = { left: Math.round(row.left), bottom: Math.round(window.innerHeight - row.top + 8) }

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (!root.current?.contains(target) && !anchor.contains(target)) onClose()
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', onClose)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', onClose)
    }
  }, [anchor, onClose])

  const leave = async () => {
    setBusy(true)
    await logOut()
    onClose()
  }

  const askOrLeave = () => {
    const lost = logOutWarnings()
    if (lost.length) setConfirming(lost)
    else void leave()
  }

  const dark = settings.appearance === 'system' ? !systemLight : settings.appearance !== 'light'

  return createPortal(
    <div ref={root} className="account-menu" style={style} role="menu" aria-label="Settings">
      <button
        className="account-menu-item"
        role="menuitem"
        onClick={() => {
          onClose()
          onAll()
        }}
      >
        <Gear />
        All settings
      </button>
      <button
        className="account-menu-item"
        role="menuitem"
        onClick={() => {
          onClose()
          openFeedback()
        }}
      >
        {icon(FEEDBACK)}
        Send feedback
      </button>
      {/* Stays open: you see what it did. */}
      <button className="account-menu-item" role="menuitem" onClick={() => onChange({ appearance: dark ? 'light' : 'dark' })}>
        {icon(dark ? SUN : MOON)}
        {dark ? 'Light theme' : 'Dark theme'}
      </button>
      <button
        className="account-menu-item"
        role="menuitem"
        onClick={() => {
          onClose()
          onToggleRail()
        }}
      >
        {icon(PANEL)}
        {rail ? 'Expand sidebar' : 'Collapse sidebar'}
      </button>
      {signedIn && <div className="account-menu-sep" />}
      {!signedIn ? null : confirming.length ? (
        <div className="account-menu-confirm">
          {confirming.map((w) => (
            <p key={w}>{w}</p>
          ))}
          <button className="account-menu-item danger" role="menuitem" disabled={busy} onClick={() => void leave()}>
            {icon(LOG_OUT)}
            {busy ? 'Logging out…' : 'Log out anyway'}
          </button>
        </div>
      ) : (
        <button className="account-menu-item" role="menuitem" disabled={busy} onClick={askOrLeave}>
          {icon(LOG_OUT)}
          {busy ? 'Logging out…' : 'Log out'}
        </button>
      )}
    </div>,
    document.body,
  )
}
