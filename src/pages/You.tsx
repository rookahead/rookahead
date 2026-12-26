import { useState, type ReactNode } from 'react'
import { boardColors } from '../components/Board'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { PillTabs } from '../components/PillTabs'
import { Link } from '../components/Link'
import { PageHeader } from '../components/PageHeader'
import { logOutWarnings } from '../lib/logOutWarnings'
import { ACCOUNTS_ENABLED, logOut, openAccountPage, useAccount } from '../lib/account'
import { useInstall } from '../lib/install'
import { DISCORD_URL, YOUTUBE_URL } from '../lib/links'
import { DEFAULT_SETTINGS, type Appearance, type Settings } from '../lib/settings'

interface Props {
  settings: Settings
  updateSettings: (patch: Partial<Settings>) => void
}

const icon = (d: string) => (
  <svg viewBox="0 0 24 24" aria-hidden>
    <path d={d} />
  </svg>
)
const CHEVRON = icon('M9 6l6 6-6 6')

/** Phones' settings, behind the gear on your profile (the You tab): quick switches first, then the full settings, the app, and the small print. */
export function YouPage({ settings, updateSettings }: Props) {
  const { status, account } = useAccount()
  const install = useInstall()
  const [iosHelp, setIosHelp] = useState(false)
  const [warnings, setWarnings] = useState<string[]>([])
  const [leaving, setLeaving] = useState(false)
  const signedIn = status === 'signed-in' && account
  const muted = settings.soundVolume === 0
  const board = boardColors(settings.boardTheme, settings.palette)

  const leave = async () => {
    setLeaving(true)
    await logOut()
    setLeaving(false)
  }

  const rows: { to: string; label: string; hint?: string; d: string; show: boolean }[] = [
    { to: '/settings/profile', label: 'Profile', hint: signedIn ? 'Username, photo' : undefined, d: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20a7.5 7.5 0 0 1 15 0', show: ACCOUNTS_ENABLED && Boolean(signedIn) },
    { to: '/settings/linked', label: 'Linked accounts', hint: 'Chess.com, Lichess', d: 'M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1', show: true },
    { to: '/settings/appearance', label: 'Appearance', d: 'M12 3a9 9 0 1 0 0 18zM12 3a9 9 0 0 1 0 18', show: true },
    { to: '/settings/notifications', label: 'Notifications', d: 'M6.6 3.2h2.3v1.9h1.9V3.2h2.4v1.9h1.9V3.2h2.3V9c1 .9 1.4 2.1 1.4 3.4v1.9l1.6 2.3c.5.7 0 1.6-.8 1.6H4.5c-.8 0-1.3-.9-.8-1.6l1.6-2.3v-1.9c0-1.3.5-2.5 1.3-3.4ZM9.5 20.8h5', show: true },
    { to: '/settings/privacy', label: 'Privacy', d: 'M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6z', show: ACCOUNTS_ENABLED && Boolean(signedIn) },
    { to: '/settings/account', label: 'Account', hint: 'Email, password', d: 'M6 10V8a6 6 0 0 1 12 0v2M5 10h14v10H5zM12 14v2', show: ACCOUNTS_ENABLED && Boolean(signedIn) },
    { to: '/feedback', label: 'Feedback', hint: 'Bugs, ideas', d: 'M5 4.5h14A1.5 1.5 0 0 1 20.5 6v9a1.5 1.5 0 0 1-1.5 1.5h-7l-4.5 3.5v-3.5H5A1.5 1.5 0 0 1 3.5 15V6A1.5 1.5 0 0 1 5 4.5zM8 9h8M8 12h5', show: true },
    { to: '/help', label: 'Become a contributor', d: 'M12 20s-7-4.4-8.9-8.8C1.7 8 3.6 4.5 7 4.5c2 0 3.5 1.1 5 2.8 1.5-1.7 3-2.8 5-2.8 3.4 0 5.3 3.5 3.9 6.7C19 15.6 12 20 12 20z', show: true },
  ]

  // Your card is on the profile; a guest still gets signing up and logging in here.
  let who: ReactNode = null
  if (!signedIn && status !== 'loading' && ACCOUNTS_ENABLED) {
    who = (
      <section className="home-card accent-card you-guest" aria-labelledby="you-guest">
        <h2 id="you-guest">Save your progress</h2>
        <p>You’re a guest, so your games, reviews and puzzles live in this browser only. A free account keeps them on every device.</p>
        <div className="you-guest-actions">
          <button className="btn accent-btn" onClick={() => openAccountPage('signup')}>
            Sign up, it’s free
          </button>
          <button className="btn ghost" onClick={() => openAccountPage('login')}>
            Log in
          </button>
        </div>
      </section>
    )
  }

  return (
    <div className="home-page">
      <PageHeader phoneOnly back="/profile" phoneTitle="Settings" />
      <main className="you-page">
        {who}

        <section className="home-card you-list" aria-label="Quick settings">
          <div className="you-row">
            <span className="you-row-label">Theme</span>
            <PillTabs<Appearance>
              label="Theme"
              value={settings.appearance}
              options={[
                ['dark', 'Dark'],
                ['light', 'Light'],
                ['system', 'Auto'],
              ]}
              onChange={(appearance) => updateSettings({ appearance })}
            />
          </div>
          <label className="you-row">
            <span className="you-row-label">Move sounds</span>
            <span className="switch">
              <input type="checkbox" role="switch" checked={!muted} onChange={() => updateSettings({ soundVolume: muted ? DEFAULT_SETTINGS.soundVolume : 0 })} />
              <span className="switch-track" />
            </span>
          </label>
          <Link to="/settings/board" className="you-row">
            <span className="you-row-label">Board and sounds</span>
            <span className="you-row-hint">
              <span className="you-swatch" aria-hidden style={{ background: `conic-gradient(${board.light} 0 25%, ${board.dark} 0 50%, ${board.light} 0 75%, ${board.dark} 0)` }} />
              {board.label}
            </span>
            {CHEVRON}
          </Link>
        </section>

        <nav className="home-card you-list" aria-label="Settings">
          {rows
            .filter((r) => r.show)
            .map((r) => (
              <Link key={r.to} to={r.to} className="you-row">
                {icon(r.d)}
                <span className="you-row-label">{r.label}</span>
                {r.hint && <span className="you-row-hint">{r.hint}</span>}
                {CHEVRON}
              </Link>
            ))}
        </nav>

        {install.how && (
          <section className="home-card accent-card you-install" aria-labelledby="you-install">
            <span className="you-install-icon" aria-hidden>
              <svg viewBox="0 0 24 24">
                <path d="M6 3h3v2h2V3h2v2h2V3h3v5l-2 2v6l2 2v3H6v-3l2-2v-6L6 8z" />
              </svg>
            </span>
            <span className="you-install-text">
              <strong id="you-install">Get the app</strong>
              <span>{iosHelp ? 'Tap Share in Safari, then “Add to Home Screen”.' : 'Opens full screen from your home screen.'}</span>
            </span>
            {install.how === 'prompt' ? (
              <button className="btn accent-btn small" onClick={() => void install.install()}>
                Install
              </button>
            ) : (
              !iosHelp && (
                <button className="btn accent-btn small" onClick={() => setIosHelp(true)}>
                  How
                </button>
              )
            )}
          </section>
        )}

        {signedIn && (
          <button className="btn ghost you-logout" disabled={leaving} onClick={() => {
              const lost = logOutWarnings()
              if (lost.length) setWarnings(lost)
              else void leave()
            }}>
            {leaving ? 'Logging out…' : 'Log out'}
          </button>
        )}

        <nav className="you-links" aria-label="Site">
          <a href="/blog">Blog</a>
          <a href="/about">About</a>
          <a href="/privacy">Privacy</a>
          <a href="/donate">Support</a>
          <a href={DISCORD_URL}>Discord</a>
          <a href={YOUTUBE_URL}>YouTube</a>
          <a href="https://github.com/rookahead/rookahead">GitHub</a>
        </nav>
      </main>

      {warnings.length > 0 && (
        <ConfirmDialog title="Log out now?" confirm="Log out anyway" danger onConfirm={() => void leave()} onClose={() => setWarnings([])}>
          {warnings.map((w) => (
            <p key={w}>{w}</p>
          ))}
        </ConfirmDialog>
      )}
    </div>
  )
}
