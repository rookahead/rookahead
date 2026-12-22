import { useEffect, useRef, useState } from 'react'
import { markRead, type Announcement } from '../lib/news'
import { startPublicWeek, useVisibility } from '../lib/publicProfile'
import { navigate, type Route } from '../lib/router'
import { WindowDialog } from './WindowDialog'

export const PUBLIC_ID = 'public-profiles'
/** Its name, in the bell too. */
export const PUBLIC_TITLE = 'Bring your friends'

/** What it's for, then plainly what becomes public and when. */
const note = (when: string): Announcement => ({
  id: PUBLIC_ID,
  kind: 'announcement',
  title: PUBLIC_TITLE,
  date: '',
  text: [
    'Add friends, challenge them to a game, and share your profile with anyone.',
    `Your profile goes public ${when}. Anyone can then find you on the leaderboard or by your username, and see your photo, join date, ratings, activity, friends, and your Rookahead and Lichess games.`,
  ],
  link: { label: 'Privacy settings', to: '/settings/privacy' },
})
export const PUBLIC_DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' })

/** The note as the bell lists it, during its week. */
export const noteFrom = (publicFrom: number) => note(`on ${PUBLIC_DATE.format(publicFrom)}`)

/** Where it may come up by itself: never over a board, a game or a puzzle. */
const QUIET: Route[] = ['home', 'games', 'notifications']
/** How long the page has been there first. */
const WAIT_MS = 900

// Closed since the app was opened. (Once its week has begun it doesn't come back anyway.)
let closed = false

/** Told once to an account from before profiles were public: its week begins as this shows (lib/publicProfile.ts). */
export function PublicNote({ route }: { route: Route }) {
  const untold = useVisibility() === 'untold'
  const [open, setOpen] = useState(false)
  const due = untold && !closed && !open && QUIET.includes(route)
  useEffect(() => {
    if (!due) return
    let timer: ReturnType<typeof setTimeout>
    // Only where it's seen, not in a tab behind others, and not over another window.
    const wait = () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        if (document.visibilityState === 'hidden') return
        if (document.querySelector('dialog[open]')) return wait()
        setOpen(true)
        void startPublicWeek()
        markRead([PUBLIC_ID])
      }, WAIT_MS)
    }
    wait()
    document.addEventListener('visibilitychange', wait)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', wait)
    }
  }, [due])
  // It came up by itself, so its words get the focus, not a button with a ring round it.
  const words = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (open) words.current?.focus()
  }, [open])
  if (!open) return null
  const { title, text, link } = note('in a week')
  const close = () => {
    closed = true
    setOpen(false)
  }
  return (
    <WindowDialog title={title} className="announcement-dialog public-note" onClose={close}>
      <div ref={words} tabIndex={-1}>
        {text.map((p) => (
          <p key={p}>{p}</p>
        ))}
      </div>
      <button className="btn accent-btn" onClick={(e) => e.currentTarget.closest('dialog')?.close()}>
        Got it
      </button>
      <button className="link-btn" onClick={(e) => navigate(link!.to, { from: e.currentTarget.closest('dialog'), gone: close })}>
        {link!.label}
      </button>
    </WindowDialog>
  )
}
