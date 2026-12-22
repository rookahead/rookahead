import { useState } from 'react'
import { openAccountPage, useAccount } from '../lib/account'
import { SAY_MAX, sharePost } from '../lib/feed'
import { sharing, type Thing } from '../lib/feedThings'
import type { MyGame } from '../lib/myGames'
import { navigate } from '../lib/router'
import type { BoardTheme } from '../lib/settings'
import { MiniBoard } from './MiniBoard'
import { NavIcon } from './NavIcons'
import { WindowDialog } from './WindowDialog'

// Sharing on the feed: your latest good moment, ready to go, and the window that lists the rest.

const Picture = ({ thing, theme }: { thing: Thing; theme: BoardTheme }) => (
  <MiniBoard fen={thing.fen} orientation={thing.game.color} theme={theme} lastMove={thing.lastMove} grade={thing.kind === 'legendary' ? 'brilliant' : undefined} label={thing.title} />
)

/** Beside the feed; a row over it on a phone. */
export function ReadyToShare({ thing, theme, row, onShare }: { thing: Thing; theme: BoardTheme; row: boolean; onShare: () => void }) {
  const words = (
    <span className="person-text">
      <strong>{row && thing.kind === 'legendary' ? 'Your Legendary move' : thing.title}</strong>
      <small>{thing.sub}</small>
    </span>
  )
  const share = (
    <button className="btn fd-go" onClick={onShare}>
      Share
    </button>
  )
  const picture = (
    <span className="fd-thumb">
      <Picture thing={thing} theme={theme} />
    </span>
  )
  if (row)
    return (
      <section className="home-card fd-ready row" aria-label="Ready to share">
        {picture}
        {words}
        {share}
      </section>
    )
  return (
    <section className="home-card fd-ready">
      <h2>Ready to share</h2>
      {picture}
      <div>
        {words}
        {share}
      </div>
    </section>
  )
}

interface Props {
  things: Thing[] | null
  /** The one it opens at; null for the list. */
  first: Thing | null
  /** Your profile is public. */
  may: boolean
  /** Every game of yours, for what one did to your rating. */
  games: MyGame[]
  theme: BoardTheme
  /** It's on the feed. */
  onShared: () => void
  onClose: () => void
}

/** What you could share; then the one you picked, with a line of your own. */
export function ShareWindow({ things, first, may, games, theme, onShared, onClose }: Props) {
  const { username } = useAccount()
  const [thing, setThing] = useState(first)
  const [say, setSay] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const pick = (t: Thing | null) => {
    setThing(t)
    setSay('')
    setError(null)
  }
  const post = async (dialog: HTMLDialogElement | null) => {
    if (!thing || !username || busy) return
    setBusy(true)
    setError(null)
    const s = await sharing(thing, games, username).catch(() => null)
    const wrong = s ? await sharePost({ ...s, say: say.trim() }) : 'This game couldn’t be read.'
    setBusy(false)
    if (wrong) return setError(wrong)
    dialog?.close()
    onShared()
  }
  if (!may)
    return (
      <WindowDialog title="Share" className="fd-dialog" onClose={onClose}>
        <div className="fd-none">
          <p>Only a public profile can share here.</p>
          <button className="btn line-btn" onClick={(e) => navigate('/settings/privacy', { from: e.currentTarget.closest('dialog'), gone: onClose })}>
            Privacy settings
          </button>
        </div>
      </WindowDialog>
    )
  return (
    <WindowDialog title={thing?.title ?? 'Share'} className="fd-dialog" onBack={thing ? () => pick(null) : undefined} onClose={onClose}>
      {thing ? (
        <form
          className="fd-make"
          onSubmit={(e) => {
            e.preventDefault()
            void post(e.currentTarget.closest('dialog'))
          }}
        >
          <div className="fd-thumb">
            <Picture thing={thing} theme={theme} />
          </div>
          <input className="input" value={say} maxLength={SAY_MAX} placeholder="Say something" aria-label="Say something" onChange={(e) => setSay(e.target.value)} />
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button className="btn fd-go" disabled={busy}>
            Post
          </button>
        </form>
      ) : things?.length ? (
        <ul className="fd-things">
          {things.map((t) => (
            <li key={t.key}>
              <button onClick={() => pick(t)}>
                <span className="fd-thumb">
                  <Picture thing={t} theme={theme} />
                </span>
                <span className="person-text">
                  <strong>{t.title}</strong>
                  <small>{t.sub}</small>
                </span>
                <NavIcon name="next" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="fd-none">
          <p>{things ? 'Nothing to share yet. Review a game you won, or beat Cassie.' : 'Looking through your games…'}</p>
        </div>
      )}
    </WindowDialog>
  )
}

/** What Share does for whoever isn't signed in. */
export const signUpToShare = () => openAccountPage('signup')
