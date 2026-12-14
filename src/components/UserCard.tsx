import { useCallback, useState, type ReactNode } from 'react'
import { ACCOUNTS_ENABLED, openAccountPage, useAccount, type Account } from '../lib/account'
import { useRoute } from '../lib/router'
import type { Settings } from '../lib/settings'
import { AccountMenu } from './AccountMenu'
import { Face } from './DefaultFace'

interface Props {
  rail: boolean
  onSettings: () => void
  settings: Settings
  onChange: (patch: Partial<Settings>) => void
  /** The row of icons over it (Sidebar.tsx, SidebarTools). */
  tools?: ReactNode
}

/** Settings, everywhere (the app's, the board's, the engine's): a nut, a soft hexagon with a round hole, solid. */
export const Gear = () => (
  <svg viewBox="0 0 24 24" aria-hidden>
    {/* Solid even where the button draws its icons as lines. */}
    <path
      fillRule="evenodd"
      style={{ fill: 'currentColor', stroke: 'none' }}
      d="M10.09 3.5Q12 2.4 13.91 3.5L18.41 6.1Q20.31 7.2 20.31 9.4L20.31 14.6Q20.31 16.8 18.41 17.9L13.91 20.5Q12 21.6 10.09 20.5L5.59 17.9Q3.69 16.8 3.69 14.6L3.69 9.4Q3.69 7.2 5.59 6.1ZM15.3 12A3.3 3.3 0 1 0 8.7 12A3.3 3.3 0 1 0 15.3 12Z"
    />
  </svg>
)

/** Your photo or chosen piece, else your name's piece on grey (DefaultFace); `?` for a guest. */
export function AvatarFace({ account }: { account: Account | null }) {
  const { avatarUrl, username } = useAccount()
  if (!account && !username) return <>?</>
  return <Face url={avatarUrl} name={username ?? account?.name ?? ''} />
}

/**
 * Who you are and the way into settings, at the foot of the sidebar, with no box of its own: the sidebar's row of
 * icons, then you on the menu's lines. Guests get the way to sign up.
 */
export function UserCard({ rail, onSettings, settings, onChange, tools }: Props) {
  const { status, account, username, needsUsername, sync } = useAccount()
  // The account menu is open against this button.
  const [menuAt, setMenuAt] = useState<HTMLElement | null>(null)
  const closeMenu = useCallback(() => setMenuAt(null), [])
  const guest = status !== 'signed-in'
  const onProfile = useRoute() === 'games'
  const canSignUp = ACCOUNTS_ENABLED && status === 'guest'
  // Expanded, a guest gets the row, then real buttons side by side: Sign up (the one coloured thing) and Log in.
  if (canSignUp && !rail) {
    return (
      <div className="user-card guest-card">
        {tools}
        <div className="guest-card-buttons">
          <button className="btn accent-btn guest-signup" onClick={() => openAccountPage('signup')}>
            Sign up
          </button>
          <button className="btn ghost guest-login" onClick={() => openAccountPage('login')}>
            Log in
          </button>
        </div>
      </div>
    )
  }
  // Until the username arrives (just signed in, on a new device) nothing shows, rather than the Google name.
  const waiting = !username && !needsUsername && status !== 'guest'
  const face = canSignUp ? '?' : waiting ? '' : <AvatarFace account={account} />
  // In the rail only the avatar shows, so it's the way into settings (sign-up is in there too).
  const avatar = rail ? (
    <button className={`user-avatar ${guest ? 'guest' : ''}`} onClick={onSettings} aria-label="Settings" title="Settings">
      {face}
    </button>
  ) : (
    <span className={`user-avatar ${guest ? 'guest' : ''}`} aria-hidden>
      {face}
    </span>
  )
  // Signed in: you (avatar and name) are the button for the account menu, with Log out one click away. While a
  // reload restores the session, the same row shows from the username kept on this device (its menu opens once
  // it's back), so the card doesn't show another layout for a moment first.
  const restoring = status === 'loading' && !!username
  if ((status === 'signed-in' && account && !needsUsername && username) || restoring) {
    return (
      <div className="user-card stacked">
        {tools}
        <button
          className={`user-card-who ${menuAt || onProfile ? 'active' : ''}`}
          onClick={(e) => {
            if (restoring) return
            const at = e.currentTarget
            setMenuAt((open) => (open ? null : at))
          }}
          aria-haspopup="menu"
          aria-expanded={Boolean(menuAt)}
          title="Account"
        >
          <span className="user-avatar" aria-hidden>
            <AvatarFace account={account} />
          </span>
          <span className="user-card-text">
            <strong>{username}</strong>
            {/* Syncing is normally invisible; only changes stuck on this device are worth a line. */}
            {sync === 'offline' && <span className="user-card-sync offline">Offline · will sync later</span>}
          </span>
        </button>
        {menuAt && <AccountMenu anchor={menuAt} placement="up" settings={settings} onChange={onChange} onClose={closeMenu} />}
      </div>
    )
  }
  // Anyone else (and a guest on the rail): the avatar and a line, then the row.
  return (
    <div className="user-card stacked">
      {tools}
      <div className="user-card-top">
      {avatar}
      {status === 'signed-in' && account ? (
        needsUsername ? (
          <button className="user-card-text user-card-signup" onClick={() => openAccountPage()}>
            <strong>{account.name}</strong>
            <span>Choose a username</span>
          </button>
        ) : (
          <span className="user-card-text">
            <strong>{username ?? 'Signing in…'}</strong>
            {/* Syncing is normally invisible; only changes stuck on this device are worth a line. */}
            {sync === 'offline' && <span className="user-card-sync offline">Offline · will sync later</span>}
          </span>
        )
      ) : (
        <span className="user-card-text">
          <strong>{status === 'loading' ? 'Signing in…' : 'Guest'}</strong>
        </span>
      )}
      </div>
    </div>
  )
}
