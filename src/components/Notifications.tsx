import { useState, type MouseEvent } from 'react'
import { createPortal } from 'react-dom'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { useAccount } from '../lib/account'
import { answerChallenge, challengerName, useChallenges } from '../lib/challenges'
import { acceptFriend, agoText, removeFriend, useFriends, type Friend } from '../lib/friends'
import { growInto, prefetchPage } from '../lib/growInto'
import type { IncomingChallenge } from '../lib/lichessPlay'
import { BADGE_NAME, canClaim, claimFounder, earnedLately, joinedLately, useMyBadges, type BadgeKind, type Invited } from '../lib/badges'
import { answerId, answerTitle, useMyFeedback } from '../lib/feedback'
import { likesId, likesTitle, useMyLikes } from '../lib/likes'
import { dayLabel } from '../lib/myGames'
import { profilePath, publicFrom, useVisibility } from '../lib/publicProfile'
import { navigate } from '../lib/router'
import type { NotifyKind } from '../lib/settings'
import { clearNews, markNewsRead, markRead, markUnread, newsOn, newsTime, unseenNews, useNews, type Announcement } from '../lib/news'
import { BadgeMark } from './BadgeMark'
import { Face } from './DefaultFace'
import { HEART, showPost } from './FeedPost'
import { Link } from './Link'
import { SWORDS_PATH } from './PeopleIcons'
import { noteFrom, PUBLIC_DATE, PUBLIC_ID, PUBLIC_TITLE } from './PublicNote'
import { SideWindow, useSideWindow } from './SideWindow'
import { Skel } from './Skeleton'
import { UnreadIcon } from './UnreadIcon'
import { Gear } from './UserCard'
import { WindowDialog } from './WindowDialog'

// The bell: challenges to you, friend requests, our answers to your feedback (opening the Feedback page), a badge to claim or
// one you've earned (opening Become a contributor), a friend who joined with your link (opening their profile), likes on your posts (opening the post), What's new (opening its post) and announcements (opening in a window),
// less what you've turned off (Settings → Notifications). What friends write and send has its own place (Messages.tsx).
// A window over the sidebar on a wide screen, a page of its own (/notifications) on a phone.

/** A bell with the rook's battlements for its top. */
export function RookBell() {
  return (
    <svg viewBox="-.55 .05 25.2 25.2" aria-hidden>
      <path d="M6.6 3.2h2.3v1.9h1.9V3.2h2.4v1.9h1.9V3.2h2.3V9c1 .9 1.4 2.1 1.4 3.4v1.9l1.6 2.3c.5.7 0 1.6-.8 1.6H4.5c-.8 0-1.3-.9-.8-1.6l1.6-2.3v-1.9c0-1.3.5-2.5 1.3-3.4Z" />
      <path d="M9.5 19.6h5a2.5 2.5 0 0 1-5 0Z" />
    </svg>
  )
}

// Solid, on 24×24: crossed swords' one sword, a megaphone, a four-pointed star; and an arrow out, for what opens the blog.
const MEGAPHONE =
  'M19.5 3.6v15.2c0 .8-.9 1.2-1.5.7-2.2-1.8-4.3-2.7-6.5-2.9H9.7l1 3.7c.2.7-.3 1.3-1 1.3H8.2c-.5 0-.9-.3-1-.8L6.1 16.4A5 5 0 0 1 6.5 6.4h5c2.2-.2 4.3-1.1 6.5-2.9.6-.5 1.5-.7 1.5.1Z'
const BUBBLE = 'M5 4.5h14A1.5 1.5 0 0 1 20.5 6v9a1.5 1.5 0 0 1-1.5 1.5h-7l-4.5 3.5v-3.5H5A1.5 1.5 0 0 1 3.5 15V6A1.5 1.5 0 0 1 5 4.5z'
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
const badgeId = (kind: BadgeKind) => `badge-${kind}`
const joinedId = (f: Invited) => `joined-${f.username}`
/** What's in the bell, less what you've turned off or cleared, and what of it is unread. */
function useBell(off: NotifyKind[]) {
  const { items, seen, cleared, loaded, failed } = useNews()
  const incoming = useChallenges().incoming
  const { friends } = useFriends()
  const challenges = off.includes('challenges') ? [] : incoming
  const asks = off.includes('requests') ? [] : friends.filter((f) => f.status === 'pending' && f.incoming)
  const news = newsOn(items, off).filter((n) => !cleared.includes(n.id))
  // Our status or reply on what you sent, the latest first.
  const answers = useMyFeedback()
    .items.filter((f) => f.answeredAt && !cleared.includes(answerId(f)))
    .sort((a, b) => b.answeredAt! - a.answeredAt!)
  // Your profile goes public within the week: said here until it has.
  const goesPublic = publicFrom(useVisibility()) ?? 0
  const soon = goesPublic > Date.now() && !cleared.includes(PUBLIC_ID)
  // Founding member to claim, and those that came by themselves.
  const mine = useMyBadges()
  const badges = [...(canClaim(mine) ? (['founder'] as const) : []), ...earnedLately(mine)].filter((k) => !cleared.includes(badgeId(k)))
  const joined = off.includes('requests') ? [] : joinedLately(mine).filter((f) => !cleared.includes(joinedId(f)))
  const given = useMyLikes()
  const likes = off.includes('likes') ? [] : given.filter((l) => !cleared.includes(likesId(l)))
  const rest = [...challenges.map(challengeId), ...asks.map(requestId), ...badges.map(badgeId), ...joined.map(joinedId), ...likes.map(likesId), ...answers.map(answerId), ...(soon ? [PUBLIC_ID] : [])]
  const unread = new Set([...rest.filter((id) => !seen?.includes(id)), ...unseenNews(news, seen).map((n) => n.id)])
  return { challenges, asks, badges, joined, likes, answers, news, goesPublic, soon, unread, loaded, failed }
}

/** What in the bell is unread, by id: nothing until the account has said what you read on another device. */
export const useUnseen = (off: NotifyKind[]): string[] => {
  const { status, bellKnown } = useAccount()
  const { unread } = useBell(off)
  return status === 'guest' || bellKnown ? [...unread] : []
}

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
export const plain = (e: MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey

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
      {icon(SWORDS_PATH)}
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
  /** The list is being left for a page: a challenge's game, a post. */
  onGo?: () => void
}

export function NotificationList({ off, onAnnouncement, onGo }: ListProps) {
  const { challenges, asks, badges, joined, likes, answers, news, goesPublic, soon, unread, loaded, failed } = useBell(off)
  const phone = useMediaQuery('(max-width: 1140px)')
  // A request or a challenge waits for its answer, so only the rest can be cleared.
  const clearable = [...badges.map(badgeId), ...joined.map(joinedId), ...likes.map(likesId), ...answers.map(answerId), ...(soon ? [PUBLIC_ID] : []), ...news.map((n) => n.id)]
  const ids = [...challenges.map(challengeId), ...asks.map(requestId), ...clearable]
  const markAll = (read: boolean) => {
    if (read) markRead(ids)
    else markUnread(ids)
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
        {badges.map((kind) => (
          <li key={badgeId(kind)}>
            <button
              className={rowClass(unread.has(badgeId(kind)))}
              onClick={(e) => {
                markRead([badgeId(kind)])
                // Claimed where it's offered, then seen on your profile.
                if (kind === 'founder') void claimFounder()
                openPage(e, kind === 'founder' ? '/profile' : '/help', onGo)
              }}
            >
              <BadgeMark badge={{ kind, no: null }} small />
              <span>
                <strong>{kind === 'founder' ? 'Claim your badge' : 'You earned a badge'}</strong>
                <small>{BADGE_NAME[kind]}</small>
              </span>
              {unread.has(badgeId(kind)) && NEW}
            </button>
          </li>
        ))}
        {joined.map((f) => (
          <li key={joinedId(f)}>
            <button
              className={rowClass(unread.has(joinedId(f)))}
              onClick={(e) => {
                markRead([joinedId(f)])
                openPage(e, profilePath(f.username), onGo)
              }}
            >
              {face(f.username, f.avatarUrl)}
              <span>
                <strong>{f.username} joined with your link</strong>
                <small>{agoText(f.at)}</small>
              </span>
              {unread.has(joinedId(f)) && NEW}
            </button>
          </li>
        ))}
        {likes.map((l) => (
          <li key={likesId(l)}>
            <button
              className={rowClass(unread.has(likesId(l)))}
              onClick={(e) => {
                markRead([likesId(l)])
                showPost(l.post)
                openPage(e, '/feed', onGo)
              }}
            >
              {l.who ? face(l.who.username, l.who.avatarUrl) : icon(HEART)}
              <span>
                <strong>{likesTitle(l)}</strong>
                <small>{agoText(l.at)}</small>
              </span>
              {unread.has(likesId(l)) && NEW}
            </button>
          </li>
        ))}
        {answers.map((f) => (
          <li key={answerId(f)}>
            <button
              className={rowClass(unread.has(answerId(f)))}
              onClick={(e) => {
                markRead([answerId(f)])
                openPage(e, '/feedback', onGo)
              }}
            >
              {icon(BUBBLE)}
              <span>
                <strong>{answerTitle(f)}</strong>
                <small>Feedback · {dayLabel(f.answeredAt!)}</small>
              </span>
              {unread.has(answerId(f)) && NEW}
            </button>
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
          <button className="link-btn" onClick={() => clearNews(clearable)}>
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
  // A guest's is all news of ours, a first visit's most of all: a number is enough.
  const guest = useAccount().status !== 'signed-in'
  const { at, onClick, onClose } = useSideWindow()
  const [reading, setReading] = useState<{ item: Announcement; from: DOMRect } | null>(null)
  return (
    <>
      <button
        className={`icon-btn solid bell-btn ${at ? 'active' : ''}`}
        onClick={onClick}
        aria-label={unseen.length ? `Notifications: ${unseen.length} new` : 'Notifications'}
        aria-haspopup="dialog"
        aria-expanded={Boolean(at)}
        title="Notifications"
      >
        <UnreadIcon which="bell" ids={unseen} open={Boolean(at)} off={guest}>
          <RookBell />
        </UnreadIcon>
      </button>
      {at && (
        <BellWindow
          anchor={at}
          off={notifyOff}
          onClose={onClose}
          onAnnouncement={(item, from) => setReading({ item, from })}
        />
      )}
      {/* Over the page: the folded sidebar hides what else is in this row. */}
      {reading && createPortal(<AnnouncementDialog {...reading} onClose={() => setReading(null)} />, document.body)}
    </>
  )
}

function BellWindow({ anchor, off, onClose, onAnnouncement }: { anchor: HTMLElement; off: NotifyKind[]; onClose: () => void; onAnnouncement: ListProps['onAnnouncement'] }) {
  // An announcement is growing out of it.
  const [leaving, setLeaving] = useState(false)
  return (
    <SideWindow anchor={anchor} title="Notifications" action={<NotifySettings onGo={onClose} />} leaving={leaving} onClose={onClose}>
      <NotificationList
        off={off}
        onAnnouncement={(item, from) => {
          onAnnouncement(item, from)
          setLeaving(true)
          setTimeout(onClose, 120)
        }}
        onGo={onClose}
      />
    </SideWindow>
  )
}
