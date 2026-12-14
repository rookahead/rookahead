import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import { createPortal } from 'react-dom'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { answerChallenge, challengerName, useChallenges } from '../lib/challenges'
import { acceptFriend, agoText, removeFriend, setGamesSeen, useFriends, type Friend, type InboxGame } from '../lib/friends'
import { growInto, prefetchPage } from '../lib/growInto'
import type { IncomingChallenge } from '../lib/lichessPlay'
import { dayLabel } from '../lib/myGames'
import { publicFrom, useVisibility } from '../lib/publicProfile'
import { navigate } from '../lib/router'
import type { NotifyKind } from '../lib/settings'
import { clearNews, markNewsRead, markRead, markUnread, newsOn, newsTime, unseenNews, useNews, type Announcement } from '../lib/news'
import { Face } from './DefaultFace'
import { Link } from './Link'
import { noteFrom, PUBLIC_DATE, PUBLIC_ID, PUBLIC_TITLE } from './PublicNote'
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
const NEW = <i role="img" aria-label="Unread" />

const challengeId = (c: IncomingChallenge) => `challenge-${c.id}`
const requestId = (f: Friend) => `request-${f.id}`
const gameId = (g: InboxGame) => `game-${g.id}`
/** Games sent to you stay in the list this long. (They're on the Friends page until you remove them.) */
const GAMES_MS = 30 * 86_400_000

/** What's in the bell, less what you've turned off or cleared, and what of it is unread. */
function useBell(off: NotifyKind[]) {
  const { items, seen, cleared, loaded, failed } = useNews()
  const incoming = useChallenges().incoming
  const { friends, inbox } = useFriends()
  const challenges = off.includes('challenges') ? [] : incoming
  const asks = off.includes('requests') ? [] : friends.filter((f) => f.status === 'pending' && f.incoming)
  const games = off.includes('games') ? [] : inbox.filter((g) => Date.now() - g.at < GAMES_MS && !cleared.includes(gameId(g)))
  const news = newsOn(items, off).filter((n) => !cleared.includes(n.id))
  // Your profile goes public within the week: said here until it has.
  const goesPublic = publicFrom(useVisibility()) ?? 0
  const soon = goesPublic > Date.now() && !cleared.includes(PUBLIC_ID)
  // A game's seen on your account, the rest on this device.
  const rest = [...challenges.map(challengeId), ...asks.map(requestId), ...(soon ? [PUBLIC_ID] : [])]
  const unread = new Set([...rest.filter((id) => !seen?.includes(id)), ...games.filter((g) => !g.seen).map(gameId), ...unseenNews(news, seen).map((n) => n.id)])
  return { challenges, asks, games, news, goesPublic, soon, unread, loaded, failed }
}

/** How many things in the bell are unread. */
export const useUnseen = (off: NotifyKind[]): number => useBell(off).unread.size

const face = (name: string, url: string | null) => (
  <span className="user-avatar news-face" aria-hidden>
    <Face url={url} name={name} />
  </span>
)

const rowClass = (unread: boolean) => `news-row ${unread ? 'unread' : ''}`

function RequestRow({ friend: f, unread }: { friend: Friend; unread: boolean }) {
  // Until the list comes back without it.
  const [busy, setBusy] = useState(false)
  const accept = async () => {
    setBusy(true)
    if (!(await acceptFriend(f.id))) setBusy(false)
  }
  return (
    <li className={rowClass(unread)} onClick={() => markRead([requestId(f)])}>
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
      {unread && NEW}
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

function ChallengeRow({ challenge: c, unread, onGo }: { challenge: IncomingChallenge; unread: boolean; onGo?: () => void }) {
  const { friends } = useFriends()
  const { answering } = useChallenges()
  return (
    <li className={rowClass(unread)} onClick={() => markRead([challengeId(c)])}>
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
      {unread && NEW}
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
  const { challenges, asks, games, news, goesPublic, soon, unread, loaded, failed } = useBell(off)
  const phone = useMediaQuery('(max-width: 1140px)')
  // A request or a challenge waits for its answer, so only the rest can be cleared.
  const clearable = [...games.map(gameId), ...(soon ? [PUBLIC_ID] : []), ...news.map((n) => n.id)]
  const ids = [...challenges.map(challengeId), ...asks.map(requestId), ...clearable]
  const markAll = (read: boolean) => {
    void setGamesSeen(games.filter((g) => g.seen !== read).map((g) => g.id), read)
    if (read) markRead(ids)
    else markUnread(ids)
  }
  const clear = () => {
    void setGamesSeen(games.filter((g) => !g.seen).map((g) => g.id), true)
    clearNews(clearable)
  }
  return (
    <>
      <ul className="news-list" aria-busy={!loaded && !failed}>
        {challenges.map((c) => (
          <ChallengeRow key={c.id} challenge={c} unread={unread.has(challengeId(c))} onGo={onGo} />
        ))}
        {asks.map((f) => (
          <RequestRow key={f.id} friend={f} unread={unread.has(requestId(f))} />
        ))}
        {games.map((g) => (
          <li key={`game-${g.id}`}>
            <Link
              className={rowClass(!g.seen)}
              to="/profile/friends"
              onClick={(e) => {
                openPage(e, '/profile/friends', onGo)
                void setGamesSeen([g.id], true)
              }}
            >
              {face(g.from, g.fromAvatar)}
              <span>
                <strong>{g.from} sent you a game</strong>
                <small>{agoText(g.at)}</small>
              </span>
              {!g.seen && NEW}
            </Link>
          </li>
        ))}
        {soon && (
          <li>
            <button
              className={rowClass(unread.has(PUBLIC_ID))}
              onClick={(e) => {
                onAnnouncement(noteFrom(goesPublic), openerOf(e.currentTarget)!.getBoundingClientRect())
                markRead([PUBLIC_ID])
              }}
            >
              {icon(MEGAPHONE)}
              <span>
                <strong>{PUBLIC_TITLE}</strong>
                <small>Your profile goes public on {PUBLIC_DATE.format(goesPublic)}</small>
              </span>
              {unread.has(PUBLIC_ID) && NEW}
            </button>
          </li>
        )}
        {news.map((n) => {
          const inside = (
            <>
              {icon(n.kind === 'new' ? STAR : MEGAPHONE)}
              <span>
                <strong>{n.title}</strong>
                <small>
                  {n.kind === 'new' ? 'What’s new' : 'Announcement'} · {dayLabel(newsTime(n))}
                </small>
              </span>
              {n.kind === 'new' && ARROW_OUT}
              {unread.has(n.id) && NEW}
          </>
        )
        return (
          <li key={n.id}>
            {n.kind === 'announcement' ? (
              <button
                className={rowClass(unread.has(n.id))}
                onClick={(e) => {
                  onAnnouncement(n, openerOf(e.currentTarget)!.getBoundingClientRect())
                  markRead([n.id])
                }}
              >
                {inside}
              </button>
            ) : phone ? (
              // Phones show the blog in the app; on a wide screen it's a site of its own.
              <Link
                className={rowClass(unread.has(n.id))}
                to={n.href}
                onClick={(e) => {
                  openPage(e, n.href)
                  markNewsRead()
                }}
              >
                {inside}
              </Link>
            ) : (
              <a
                className={rowClass(unread.has(n.id))}
                href={n.href}
                onPointerEnter={() => prefetchPage(n.href)}
                onFocus={() => prefetchPage(n.href)}
                onClick={(e) => {
                  markNewsRead()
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
      {loaded && !ids.length && (
        <li className="news-none">
          <RookBell />
          You’re all caught up
        </li>
      )}
    </ul>
    {ids.length > 0 && (
      <footer className="news-foot">
        <button className="link-btn" onClick={() => markAll(unread.size > 0)}>
          {unread.size > 0 ? 'Mark all read' : 'Mark all unread'}
        </button>
        {clearable.length > 0 && (
          <button className="link-btn" onClick={clear}>
            Clear
          </button>
        )}
      </footer>
    )}
    </>
  )
}

/** The way to choose what's in the list. */
export const NotifySettings = ({ onGo }: { onGo?: () => void }) => (
  <Link to="/settings/notifications" className="btn line-btn round news-settings" onClick={(e) => openPage(e, '/settings/notifications', onGo)} aria-label="Notification settings" title="Notification settings">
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
