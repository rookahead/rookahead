import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { logOut, useAccount } from '../lib/account'
import { logOutWarnings } from '../lib/logOutWarnings'
import { unseenCount, useFriends } from '../lib/friends'
import { DISCORD_URL } from '../lib/links'
import { navigate } from '../lib/router'
import { DISCORD_MARK } from './Sidebar'
import { AvatarFace, Gear } from './UserCard'

interface Props {
  /** The button that opened it: the menu sits against it. */
  anchor: HTMLElement
  /** 'up' from the sidebar's foot, 'down' from the phone's header. */
  placement: 'up' | 'down'
  onClose: () => void
}

const LOG_OUT = 'M9 4H5v16h4M14 8l4 4-4 4M18 12H9'
export const PROFILE = 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20a7.5 7.5 0 0 1 15 0'
const FRIENDS = 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14a6.5 6.5 0 0 1 3.5 6'

const icon = (d: string) => (
  <svg viewBox="0 0 24 24" aria-hidden>
    <path d={d} />
  </svg>
)

/** Who you're signed in as, with the ways to your profile, settings, and out. Drawn over the page,
 *  so the sidebar (which scrolls, and so clips) can't cut it off. */
export function AccountMenu({ anchor, placement, onClose }: Props) {
  const { account, username } = useAccount()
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

  const unseen = unseenCount(useFriends())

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
      <button className="account-menu-item" role="menuitem" onClick={() => go('/friends')}>
        {icon(FRIENDS)}
        Friends
        {unseen > 0 && <span className="account-menu-count">{unseen}</span>}
      </button>
      <button className="account-menu-item" role="menuitem" onClick={() => go('/settings')}>
        <Gear />
        Settings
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
