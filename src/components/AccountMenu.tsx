import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { logOut, useAccount } from '../lib/account'
import { logOutWarnings } from '../lib/logOutWarnings'
import { DISCORD_URL } from '../lib/links'
import { navigate } from '../lib/router'
import { DEFAULT_SETTINGS, type Settings } from '../lib/settings'
import { DISCORD_MARK } from './Sidebar'
import { AvatarFace, Gear } from './UserCard'

interface Props {
  /** The button that opened it: the menu sits against it. */
  anchor: HTMLElement
  /** 'up' from the sidebar's foot, 'down' from the phone's header. */
  placement: 'up' | 'down'
  settings: Settings
  onChange: (patch: Partial<Settings>) => void
  onClose: () => void
}

const LOG_OUT = 'M9 4H5v16h4M14 8l4 4-4 4M18 12H9'
export const PROFILE = 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20a7.5 7.5 0 0 1 15 0'
const SUN = 'M12 3v2M12 19v2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M3 12h2M19 12h2M5.6 18.4 7 17M17 7l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z'
const MOON = 'M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z'
const SPEAKER = 'M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11'
const MUTED = 'M4 9.5h3.5L12 5.5v13l-4.5-4H4zM16 9.5l5 5M21 9.5l-5 5'

const icon = (d: string) => (
  <svg viewBox="0 0 24 24" aria-hidden>
    <path d={d} />
  </svg>
)

/** Who you're signed in as, with the ways to your profile, settings, and out, and the theme and sounds. Drawn over the page,
 *  so the sidebar (which scrolls, and so clips) can't cut it off. */
export function AccountMenu({ anchor, placement, settings, onChange, onClose }: Props) {
  const { account, username } = useAccount()
  const systemLight = useMediaQuery('(prefers-color-scheme: light)')
  const root = useRef<HTMLDivElement>(null)
  const [confirming, setConfirming] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  // The button is already on screen (it was just clicked), so it can be measured here. A resize closes the menu.
  const r = anchor.getBoundingClientRect()
  // On whole pixels: half a pixel blurs the icons, and they jump into place.
  const style: CSSProperties =
    placement === 'up' ? { left: Math.round(r.left), bottom: Math.round(window.innerHeight - r.top + 8) } : { right: Math.round(window.innerWidth - r.right), top: Math.round(r.bottom + 8) }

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

  const go = (path: string) => {
    onClose()
    navigate(path)
  }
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
  const muted = settings.soundVolume === 0

  return createPortal(
    <div ref={root} className={`account-menu ${placement}`} style={style} role="menu" aria-label="Account">
      <div className="account-menu-who">
        <span className="user-avatar" aria-hidden>
          <AvatarFace account={account} />
        </span>
        <span className="account-menu-text">
          <strong>{username ?? account?.name}</strong>
        </span>
      </div>
      <button className="account-menu-item" role="menuitem" onClick={() => go('/profile')}>
        {icon(PROFILE)}
        Profile
      </button>
      <button className="account-menu-item" role="menuitem" onClick={() => go('/settings')}>
        <Gear />
        Settings
      </button>
      {/* These two stay open: you see (or hear) what they did. */}
      <button className="account-menu-item" role="menuitem" onClick={() => onChange({ appearance: dark ? 'light' : 'dark' })}>
        {icon(dark ? SUN : MOON)}
        {dark ? 'Light theme' : 'Dark theme'}
      </button>
      <button className="account-menu-item" role="menuitem" onClick={() => onChange({ soundVolume: muted ? DEFAULT_SETTINGS.soundVolume : 0 })}>
        {icon(muted ? MUTED : SPEAKER)}
        {muted ? 'Sounds on' : 'Sounds off'}
      </button>
      <a className="account-menu-item community" role="menuitem" href={DISCORD_URL} target="_blank" rel="noopener noreferrer" onClick={onClose}>
        {DISCORD_MARK}
        Community
      </a>
      <div className="account-menu-sep" />
      {confirming.length ? (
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
