import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import { createPortal } from 'react-dom'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { answerChallenge, challengerName, useChallenges } from '../lib/challenges'
import { acceptFriend, agoText, removeFriend, unseenCount, useFriends, type Friend } from '../lib/friends'
import { growInto, prefetchPage } from '../lib/growInto'
import type { IncomingChallenge } from '../lib/lichessPlay'
import { dayLabel } from '../lib/myGames'
import { publicFrom, useVisibility } from '../lib/publicProfile'
import { navigate } from '../lib/router'
import type { NotifyKind } from '../lib/settings'
import { markNewsSeen, newsOn, newsTime, unseenNews, useNews, type Announcement } from '../lib/news'
import { Face } from './DefaultFace'
import { Link } from './Link'
import { noteFrom, PUBLIC_DATE, PUBLIC_TITLE } from './PublicNote'
import { Skel } from './Skeleton'
import { Gear } from './UserCard'
import { WindowDialog } from './WindowDialog'

// The bell: challenges to you, friend requests, games from friends, What's new (opening its post) and announcements
// (opening in a window), less what you've turned off (Settings → Notifications). A window over the sidebar on a wide
// screen, a page of its own (/notifications) on a phone.

/** A bell with the rook's battlements for its top. */
export function RookBell() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <path d="M6.6 3.2h2.3v1.9h1.9V3.2h2.4v1.9h1.9V3.2h2.3V9c1 .9 1.4 2.1 1.4 3.4v1.9l1.6 2.3c.5.7 0 1.6-.8 1.6H4.5c-.8 0-1.3-.9-.8-1.6l1.6-2.3v-1.9c0-1.3.5-2.5 1.3-3.4Z" />
      <path d="M9.5 19.6h5a2.5 2.5 0 0 1-5 0Z" />
    </svg>
  )
}

// Solid, on 24×24: crossed swords' one sword, a megaphone, a four-pointed star; and an arrow out, for what opens the blog.
const SWORD = 'M20.5 3.5l-.6 4.3-8.7 8.7 1.3 1.3-1.6 1.6-2.3-2.3-3 3a1.5 1.5 0 0 1-2.1 0 1.5 1.5 0 0 1 0-2.1l3-3-2.3-2.3 1.6-1.6 1.3 1.3 8.7-8.7Z'
const MEGAPHONE =
  'M19.5 3.6v15.2c0 .8-.9 1.2-1.5.7-2.2-1.8-4.3-2.7-6.5-2.9H9.7l1 3.7c.2.7-.3 1.3-1 1.3H8.2c-.5 0-.9-.3-1-.8L6.1 16.4A5 5 0 0 1 6.5 6.4h5c2.2-.2 4.3-1.1 6.5-2.9.6-.5 1.5-.7 1.5.1Z'
const STAR = 'M12 2.5l2.3 6.2c.2.5.5.8 1 1l6.2 2.3-6.2 2.3c-.5.2-.8.5-1 1L12 21.5l-2.3-6.2c-.2-.5-.5-.8-1-1L2.5 12l6.2-2.3c.5-.2.8-.5 1-1Z'

const icon = (d: string) => (
  <svg viewBox="0 0 24 24" aria-hidden>
    <path d={d} />
  </svg>
)
const ARROW_OUT = (
  <svg className="news-out" viewBox="0 0 24 24" aria-hidden>
    <path d="M7.5 16.5 16.5 7.5M9 7.5h7.5V15" />
  </svg>
)
const NEW = <i role="img" aria-label="New" />

/** How many things you haven't seen: challenges and requests waiting for an answer, games from friends, and news. */
export function useUnseen(off: NotifyKind[]): number {
  const { items, seen } = useNews()
  const challenges = useChallenges().incoming.length
  return (off.includes('challenges') ? 0 : challenges) + unseenCount(useFriends(), off) + unseenNews(newsOn(items, off), seen).length
}

const face = (name: string, url: string | null) => (
  <span className="user-avatar news-face" aria-hidden>
    <Face url={url} name={name} />
  </span>
)

function RequestRow({ friend: f }: { friend: Friend }) {
  // Until the list comes back without it.
  const [busy, setBusy] = useState(false)
  const accept = async () => {
    setBusy(true)
    if (!(await acceptFriend(f.id))) setBusy(false)
  }
  return (
    <li className="news-row">
      {face(f.username, f.avatarUrl)}
      <span>
        <strong>{f.username} wants to be friends</strong>
        <small>{agoText(f.since)}</small>
      </span>
      <span className="news-answers">
        <button className="link-btn accept" disabled={busy} onClick={() => void accept()}>
          Accept
        </button>
        <button className="link-btn" disabled={busy} onClick={() => void removeFriend(f.id)}>
          Decline
        </button>
      </span>
    </li>
  )
}

/** A plain click, not one for a new tab. */
const plain = (e: MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey

/** What a page opened from here grows out of: the bell's window, or on its page the row (the list, for the button in the bar). */
const openerOf = (el: Element) => el.closest('.bell-window') ?? el.closest('.news-row') ?? document.querySelector('.news-page .home-card')

/** Opens a page of the app out of what was clicked. */
function openPage(e: MouseEvent<HTMLElement>, to: string, gone?: () => void) {
  if (!plain(e)) return
  e.preventDefault()
  navigate(to, { from: openerOf(e.currentTarget), gone })
}

function ChallengeRow({ challenge: c, onGo }: { challenge: IncomingChallenge; onGo?: () => void }) {
  const { friends } = useFriends()
  const { answering } = useChallenges()
  return (
    <li className="news-row">
      {icon(SWORD)}
      <span>
        <strong>{challengerName(c, friends)} challenges you</strong>
        <small>{[c.clock ?? 'No clock', c.rated ? 'Rated' : 'Casual'].join(' · ')}</small>
      </span>
      <span className="news-answers">
        {c.playable ? (
          <button className="link-btn accept" disabled={answering != null} onClick={(e) => void answerChallenge(c.id, true, { from: openerOf(e.currentTarget), gone: onGo })}>
            Accept
          </button>
        ) : (
          // Not one Rookahead's board can play: bullet, or another kind of chess.
          <a className="link-btn accept" href={`https://lichess.org/${c.id}`} target="_blank" rel="noreferrer">
            Lichess
          </a>
        )}
        <button className="link-btn" disabled={answering != null} onClick={() => void answerChallenge(c.id, false)}>
          Decline
        </button>
      </span>
    </li>
  )
}

interface ListProps {
  /** What you've turned off. */
  off: NotifyKind[]
  /** `from`: where it was opened from, for its window to grow out of. */
  onAnnouncement: (a: Announcement, from: DOMRect) => void
  /** The list is being left for a page: a challenge's game, Friends, a post. */
  onGo?: () => void
}

export function NotificationList({ off, onAnnouncement, onGo }: ListProps) {
  const challenges = useChallenges().incoming
  const incoming = off.includes('challenges') ? [] : challenges
  const friends = useFriends()
  const asks = off.includes('requests') ? [] : friends.friends.filter((f) => f.status === 'pending' && f.incoming)
  const games = off.includes('games') ? [] : friends.inbox.filter((g) => !g.seen)
  const { items: all, seen, loaded, failed } = useNews()
  const items = newsOn(all, off)
  // Your profile goes public within the week: said here until it has.
  const visibility = useVisibility()
  const goesPublic = publicFrom(visibility) ?? 0
  const soon = goesPublic > Date.now()
  const phone = useMediaQuery('(max-width: 1140px)')
  // Seen as the list opens, but still marked new in it until it's closed.
  const [fresh, setFresh] = useState<string[] | null>(null)
  useEffect(() => {
    if (!loaded || fresh) return
    setFresh(unseenNews(all, seen).map((n) => n.id))
    markNewsSeen()
  }, [loaded, fresh, all, seen])
  return (
    <ul className="news-list" aria-busy={!loaded && !failed}>
      {incoming.map((c) => (
        <ChallengeRow key={c.id} challenge={c} onGo={onGo} />
      ))}
      {asks.map((f) => (
        <RequestRow key={f.id} friend={f} />
      ))}
      {games.map((g) => (
        <li key={`game-${g.id}`}>
          <Link className="news-row" to="/profile/friends" onClick={(e) => openPage(e, '/profile/friends', onGo)}>
            {face(g.from, g.fromAvatar)}
            <span>
              <strong>{g.from} sent you a game</strong>
              <small>{agoText(g.at)}</small>
            </span>
            {NEW}
          </Link>
        </li>
      ))}
      {soon && (
        <li>
          <button className="news-row" onClick={(e) => onAnnouncement(noteFrom(goesPublic), openerOf(e.currentTarget)!.getBoundingClientRect())}>
            {icon(MEGAPHONE)}
            <span>
              <strong>{PUBLIC_TITLE}</strong>
              <small>Your profile goes public on {PUBLIC_DATE.format(goesPublic)}</small>
            </span>
          </button>
        </li>
      )}
      {items.map((n) => {
        const inside = (
          <>
            {icon(n.kind === 'new' ? STAR : MEGAPHONE)}
            <span>
              <strong>{n.title}</strong>
              <small>
                {n.kind === 'new' ? 'What’s new' : 'Announcement'} · {dayLabel(newsTime(n))}
              </small>
            </span>
            {fresh?.includes(n.id) && NEW}
            {n.kind === 'new' && ARROW_OUT}
          </>
        )
        return (
          <li key={n.id}>
            {n.kind === 'announcement' ? (
              <button className="news-row" onClick={(e) => onAnnouncement(n, openerOf(e.currentTarget)!.getBoundingClientRect())}>
                {inside}
              </button>
            ) : phone ? (
              // Phones show the blog in the app; on a wide screen it's a site of its own.
              <Link className="news-row" to={n.href} onClick={(e) => openPage(e, n.href)}>
                {inside}
              </Link>
            ) : (
              <a
                className="news-row"
                href={n.href}
                onPointerEnter={() => prefetchPage(n.href)}
                onFocus={() => prefetchPage(n.href)}
                onClick={(e) => {
                  if (!plain(e)) return
                  e.preventDefault()
                  growInto(n.href, e.currentTarget.closest('.bell-window, .home-card'), onGo)
                }}
              >
                {inside}
              </a>
            )}
          </li>
        )
      })}
      {!loaded &&
        !failed &&
        [0, 1].map((i) => (
          <li key={i} className="news-row">
            <Skel w="22px" h="22px" />
            <Skel w="60%" h="16px" />
          </li>
        ))}
      {failed && !loaded && <li className="news-note">The news didn’t load. Check your connection.</li>}
      {loaded && !items.length && !soon && !incoming.length && !asks.length && !games.length && (
        <li className="news-none">
          <RookBell />
          You’re all caught up
        </li>
      )}
    </ul>
  )
}

/** The way to choose what's in the list. */
export const NotifySettings = ({ onGo }: { onGo?: () => void }) => (
  <Link to="/settings/notifications" className="icon-btn news-settings" onClick={(e) => openPage(e, '/settings/notifications', onGo)} aria-label="Notification settings" title="Notification settings">
    <Gear />
  </Link>
)

/** An announcement, in a window. */
export function AnnouncementDialog({ item, from, onClose }: { item: Announcement; from: DOMRect; onClose: () => void }) {
  return (
    <WindowDialog title={item.title} className="announcement-dialog" from={from} onClose={onClose}>
      {item.text.map((p) => (
        <p key={p}>{p}</p>
      ))}
      {item.link && (
        <button
          className="btn accent-btn"
          onClick={(e) => navigate(item.link!.to, { from: e.currentTarget.closest('dialog'), gone: onClose })}
        >
          {item.link.label}
        </button>
      )}
    </WindowDialog>
  )
}

/** The bell in the sidebar's row of icons, and its window over them. */
export function BellButton({ notifyOff }: { notifyOff: NotifyKind[] }) {
  const unseen = useUnseen(notifyOff)
  const [at, setAt] = useState<HTMLElement | null>(null)
  const [reading, setReading] = useState<{ item: Announcement; from: DOMRect } | null>(null)
  return (
    <>
      <button
        className={`icon-btn solid bell-btn ${at ? 'active' : ''}`}
        onClick={(e) => {
          const el = e.currentTarget
          setAt((open) => (open ? null : el))
        }}
        aria-label={unseen ? `Notifications: ${unseen} new` : 'Notifications'}
        aria-haspopup="dialog"
        aria-expanded={Boolean(at)}
        title="Notifications"
      >
        <RookBell />
        {unseen > 0 && <i className="bell-dot" />}
      </button>
      {at && (
        <BellWindow
          anchor={at}
          off={notifyOff}
          onClose={() => setAt(null)}
          onAnnouncement={(item, from) => setReading({ item, from })}
        />
      )}
      {/* Over the page: the folded sidebar hides what else is in this row. */}
      {reading && createPortal(<AnnouncementDialog {...reading} onClose={() => setReading(null)} />, document.body)}
    </>
  )
}

/** Drawn over the page, so the sidebar (which scrolls, and so clips) can't cut it off. */
function BellWindow({ anchor, off, onClose, onAnnouncement }: { anchor: HTMLElement; off: NotifyKind[]; onClose: () => void; onAnnouncement: ListProps['onAnnouncement'] }) {
  const root = useRef<HTMLDivElement>(null)
  // An announcement is growing out of it.
  const [leaving, setLeaving] = useState(false)
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    root.current?.focus({ preventScroll: true })
    const gone = () => close.current()
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (!root.current?.contains(target) && !anchor.contains(target)) gone()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      gone()
      anchor.focus()
    }
    document.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', gone)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', gone)
    }
  }, [anchor])
  // Against the row it opened from, at the sidebar's own edge.
  const row = (anchor.parentElement ?? anchor).getBoundingClientRect()
  const style: CSSProperties = { left: Math.round(row.left), bottom: Math.round(window.innerHeight - row.top + 8), maxHeight: Math.round(row.top - 20) }
  return createPortal(
    <div ref={root} className={`bell-window ${leaving ? 'leaving' : ''}`} role="dialog" aria-label="Notifications" tabIndex={-1} style={style}>
      <header>
        <h2>Notifications</h2>
        <NotifySettings onGo={onClose} />
      </header>
      <NotificationList
        off={off}
        onAnnouncement={(item, from) => {
          onAnnouncement(item, from)
          setLeaving(true)
          setTimeout(() => close.current(), 120)
        }}
        onGo={onClose}
      />
    </div>,
    document.body,
  )
}
