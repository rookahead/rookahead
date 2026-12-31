import { useState, type ReactNode } from 'react'
import { ACCOUNTS_ENABLED, openAccountPage, useAccount } from '../lib/account'
import { isRookahead } from '../lib/chat'
import { acceptFriend, agoText, blockPlayer, removeFriend, requestFriend, unseenCount, useFriends, type Friend, type RequestResult } from '../lib/friends'
import { suggestDraft } from '../lib/drafts'
import { askForFriend } from '../lib/onlineSetup'
import { presenceOf, useOnLichess, type Presence } from '../lib/playingNow'
import { profilePath } from '../lib/publicProfile'
import { navigate } from '../lib/router'
import type { NotifyKind } from '../lib/settings'
import { ConfirmDialog } from './ConfirmDialog'
import { Face } from './DefaultFace'
import { Link } from './Link'
import { plain } from './Notifications'
import { BUBBLE, EYE, FRIENDS_ICON, PLUS, Ringed, SWORDS } from './PeopleIcons'
import { PillTabs } from './PillTabs'
import { SideWindow, useSideWindow } from './SideWindow'
import { Skel } from './Skeleton'
import { UnreadCount } from './UnreadIcon'
import { WindowDialog } from './WindowDialog'

// Your friends: the sidebar's window with a few of them and the requests, and the parts its page (pages/Friends.tsx)
// and Messages share.

/** Someone's photo, with a green dot while they're around. */
export function PersonFace({ name, url, here = false }: { name: string; url: string | null; here?: boolean }) {
  return (
    <span className={`person-face ${here ? 'here' : ''}`} aria-hidden>
      <span className={`user-avatar ${isRookahead(name) ? 'ours' : ''}`}>
        {isRookahead(name) ? <img src="/favicon.svg" alt="" /> : <Face url={url} name={name} />}
      </span>
    </span>
  )
}

export type FriendHere = Friend & { presence: Presence }

/** Your friends, whoever's playing first, then who's around, then who was last. */
export function useFriendsHere(): { friends: FriendHere[]; incoming: Friend[]; sent: Friend[]; loaded: boolean } {
  const { friends, loaded } = useFriends()
  const mine = friends.filter((f) => f.status === 'accepted')
  const on = useOnLichess(mine.map((f) => f.lichess))
  const rank = (f: FriendHere) => (f.presence.game ? 2 : f.presence.here ? 1 : 0)
  return {
    friends: mine.map((f) => ({ ...f, presence: presenceOf(f, on) })).sort((a, b) => rank(b) - rank(a) || (b.activeAt ?? 0) - (a.activeAt ?? 0)),
    incoming: friends.filter((f) => f.status === 'pending' && f.incoming),
    sent: friends.filter((f) => f.status === 'pending' && !f.incoming),
    loaded,
  }
}

/** Goes to a page, out of the window it was asked for in (when there is one). Home's Play a friend just closes as the page comes:
 * a whole board growing out of that small window looked wrong. */
export const leaveFor = (path: string, el: Element, gone?: () => void) => navigate(path, { from: el.closest('.bell-window, dialog:not(.play-friend-dialog)'), gone })

export const messagesPath = (name: string) => `/messages/${name}`

/** Challenging a friend who hasn't connected Lichess, where online games are: ask them to. */
export function NoLichessDialog({ name, onAsk, onClose }: { name: string; /** Off to the chat. */ onAsk: () => void; onClose: () => void }) {
  return (
    <ConfirmDialog
      title={`${name} hasn’t connected Lichess`}
      confirm="Message"
      onConfirm={() => {
        suggestDraft(name, 'Want to play? Connect Lichess in your Rookahead settings and I’ll challenge you.')
        onClose()
        onAsk()
      }}
      onClose={onClose}
    >
      <p>Games with friends are played on Lichess. Ask them to connect it, then you can challenge them.</p>
    </ConfirmDialog>
  )
}

/** Play them, or watch the game they're in. */
export function PlayOrWatch({ friend: f, presence, words = false, bare = false, ringed = false, onGo }: { friend: { username: string; lichess: string | null }; presence: Presence; /** With its word, rather than the icon alone. */ words?: boolean; /** The word alone, on a list whose heading says it's to play. */ bare?: boolean; /** In a circle. */ ringed?: boolean; onGo?: () => void }) {
  const [asking, setAsking] = useState<Element | null>(null)
  const { friends } = useFriends()
  const label = presence.game ? 'Watch' : bare ? 'Play' : 'Challenge'
  return (
    <>
      <button
        className={`${bare ? 'btn line-btn person-play' : words ? `btn ${presence.game ? 'accent-btn' : 'line-btn'} person-play` : 'person-btn'} ${presence.game ? 'watch' : ''}`}
        aria-label={words ? undefined : `${label} ${f.username}`}
        title={words || bare ? undefined : label}
        onClick={(e) => {
          if (presence.game) return leaveFor(`/watch/${presence.game.id}`, e.currentTarget, onGo)
          // A friend can be played here; anyone else, on Lichess.
          const mate = friends.find((x) => x.status === 'accepted' && x.username === f.username)
          if (!mate && !f.lichess) return setAsking(e.currentTarget)
          askForFriend(mate ? { mate: mate.username } : { friend: f.lichess! })
          leaveFor('/play/friend', e.currentTarget, onGo)
        }}
      >
        {bare ? null : ringed ? presence.game ? <Ringed icon={EYE} size={22.9} /> : <Ringed icon={SWORDS} /> : presence.game ? EYE : SWORDS}
        {(words || bare) && label}
      </button>
      {asking && <NoLichessDialog name={f.username} onAsk={() => leaveFor(messagesPath(f.username), asking, onGo)} onClose={() => setAsking(null)} />}
    </>
  )
}

export const MessageButton = ({ name, onGo }: { name: string; onGo?: () => void }) => (
  <button className="person-btn" aria-label={`Message ${name}`} title="Message" onClick={(e) => leaveFor(messagesPath(name), e.currentTarget, onGo)}>
    <Ringed icon={BUBBLE} />
  </button>
)

export const PresenceLine = ({ presence }: { presence: Presence }) => <small className={presence.here && !presence.game ? 'here' : ''}>{presence.text}</small>

/** Until the list is in. */
export const PeopleSkeleton = ({ rows = 3 }: { rows?: number }) => (
  <>
    {Array.from({ length: rows }, (_, i) => (
      <li key={i} className="person-row">
        <span className="person-face">
          <Skel w="var(--face)" h="var(--face)" className="skel-round" />
        </span>
        <span className="person-text">
          <Skel w="110px" h="14px" />
        </span>
      </li>
    ))}
  </>
)

/** Requests to you, then the ones you've sent. */
export function Requests({ incoming, sent }: { incoming: Friend[]; sent: Friend[] }) {
  // Until the list comes back without it.
  const [busy, setBusy] = useState<number | null>(null)
  const accept = async (f: Friend) => {
    setBusy(f.id)
    await acceptFriend(f.id)
    setBusy(null)
  }
  if (!incoming.length && !sent.length) return <p className="people-none">No requests</p>
  return (
    <ul className="people">
      {incoming.map((f) => (
        <li key={f.id} className="person-row">
          <PersonFace name={f.username} url={f.avatarUrl} />
          <span className="person-text">
            <strong>{f.username}</strong>
            <small>{agoText(f.since)}</small>
          </span>
          <span className="person-answers">
            <button className="link-btn accept" disabled={busy === f.id} onClick={() => void accept(f)}>
              Accept
            </button>
            <button className="link-btn" disabled={busy === f.id} onClick={() => void removeFriend(f.id)}>
              Decline
            </button>
          </span>
        </li>
      ))}
      {sent.length > 0 && <li className="people-sub">Sent</li>}
      {sent.map((f) => (
        <li key={f.id} className="person-row">
          <PersonFace name={f.username} url={f.avatarUrl} />
          <span className="person-text">
            <strong>{f.username}</strong>
            <small>{agoText(f.since)}</small>
          </span>
          <span className="person-answers">
            <button className="link-btn" onClick={() => void removeFriend(f.id)}>
              Cancel
            </button>
          </span>
        </li>
      ))}
    </ul>
  )
}

export const RESULT: Record<RequestResult, string> = {
  sent: 'Request sent',
  accepted: 'They had asked you already: you’re friends now.',
  already: 'You’re already friends, or a request is waiting.',
  self: 'That’s you.',
  'not-found': 'No Rookahead player by that username.',
  blocked: 'You’ve blocked them. Settings → Privacy has the way back.',
  busy: 'You’ve sent a lot of requests this hour. Try again later.',
  error: 'Couldn’t send the request. Check your connection and try again.',
}

/** A username, and the request to them. */
export function AddFriendForm() {
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<RequestResult | null>(null)
  const add = async () => {
    if (!name.trim() || busy) return
    setBusy(true)
    const r = await requestFriend(name)
    setBusy(false)
    setResult(r)
    if (r === 'sent' || r === 'accepted') setName('')
  }
  return (
    <form
      className="add-friend"
      onSubmit={(e) => {
        e.preventDefault()
        void add()
      }}
    >
      <input
        className="input"
        value={name}
        onChange={(e) => {
          setName(e.target.value)
          setResult(null)
        }}
        placeholder="Username"
        aria-label="Their Rookahead username"
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
      />
      <button className="btn accent-btn" disabled={busy || !name.trim()}>
        {busy ? 'Sending…' : 'Add friend'}
      </button>
      {result && (
        <p className={result === 'sent' || result === 'accepted' ? 'friends-ok' : 'form-error'} role="status">
          {RESULT[result]}
        </p>
      )}
    </form>
  )
}

/** A round plus that opens Add a friend in a window. */
export function AddFriendButton() {
  const [from, setFrom] = useState<DOMRect | null>(null)
  return (
    <>
      <button className="btn line-btn round news-settings" onClick={(e) => setFrom(e.currentTarget.getBoundingClientRect())} aria-label="Add a friend" title="Add a friend">
        {PLUS}
      </button>
      {from && (
        <WindowDialog title="Add a friend" className="add-friend-dialog" from={from} onClose={() => setFrom(null)}>
          <AddFriendForm />
        </WindowDialog>
      )}
    </>
  )
}

/** Asks before ending a friendship, or blocking someone. `onDone` once it has happened. */
export function PartDialog({ kind, name, friendship, onDone, onClose }: { kind: 'remove' | 'block'; name: string; friendship?: number; onDone?: () => void; onClose: () => void }) {
  const [failed, setFailed] = useState(false)
  const act = async () => {
    const ok = kind === 'block' ? await blockPlayer(name) : friendship != null && (await removeFriend(friendship))
    if (!ok) return setFailed(true)
    onClose()
    onDone?.()
  }
  return (
    <ConfirmDialog key={String(failed)} title={kind === 'block' ? `Block ${name}?` : `Remove ${name}?`} confirm={kind === 'block' ? 'Block' : 'Remove'} danger onConfirm={() => void act()} onClose={onClose}>
      <p>{kind === 'block' ? 'You won’t be friends anymore, and neither of you can message, add or see the other.' : 'You won’t be friends anymore.'}</p>
      {failed && <p className="form-error">That didn’t work. Check your connection and try again.</p>}
    </ConfirmDialog>
  )
}

/** For someone not signed in. */
export function PeopleGuest({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="people-guest">
      <h2>{title}</h2>
      <p>{children}</p>
      {ACCOUNTS_ENABLED && (
        <div className="friends-guest-actions">
          <button className="btn accent-btn" onClick={() => openAccountPage('signup')}>
            Sign up
          </button>
          <button className="btn line-btn" onClick={() => openAccountPage('login')}>
            Log in
          </button>
        </div>
      )}
    </section>
  )
}

export const FriendsGuest = () => <PeopleGuest title="Add your friends">See who’s around, write to them, and send them games.</PeopleGuest>

type Tab = 'friends' | 'requests'
/** Friends and Requests, with how many wait for your answer. */
export function FriendTabs({ tab, waiting, onTab }: { tab: Tab; waiting: number; onTab: (t: Tab) => void }) {
  const options: [Tab, ReactNode][] = [
    ['friends', 'Friends'],
    [
      'requests',
      <>
        Requests
        {waiting > 0 && <b>{waiting}</b>}
      </>,
    ],
  ]
  return <PillTabs className="people-tabs" label="Show" value={tab} options={options} onChange={onTab} />
}

/** Friends in the sidebar's row of icons, with a dot while a request waits, and its window. */
export function FriendsButton({ notifyOff }: { /** What you've turned off. */ notifyOff: NotifyKind[] }) {
  const waiting = unseenCount(useFriends(), notifyOff)
  const { at, onClick, onClose } = useSideWindow()
  return (
    <>
      <button
        className={`icon-btn solid friends-btn ${at ? 'active' : ''}`}
        onClick={onClick}
        aria-label={waiting ? `Friends: ${waiting} new` : 'Friends'}
        aria-haspopup="dialog"
        aria-expanded={Boolean(at)}
        title="Friends"
      >
        {FRIENDS_ICON}
        <UnreadCount n={waiting} />
      </button>
      {at && <FriendsWindow anchor={at} onClose={onClose} />}
    </>
  )
}

function FriendsWindow({ anchor, onClose }: { anchor: HTMLElement; onClose: () => void }) {
  const signedIn = useAccount().status === 'signed-in'
  const { friends, incoming, sent, loaded } = useFriendsHere()
  // Opened with someone waiting, it starts on them.
  const [tab, setTab] = useState<Tab>(incoming.length ? 'requests' : 'friends')
  if (!signedIn)
    return (
      <SideWindow anchor={anchor} title="Friends" className="people-window" onClose={onClose}>
        <FriendsGuest />
      </SideWindow>
    )
  return (
    <SideWindow anchor={anchor} title="Friends" className="people-window" action={<AddFriendButton />} onClose={onClose}>
      <FriendTabs tab={tab} waiting={incoming.length} onTab={setTab} />
      <div className="people-scroll">
        {tab === 'requests' ? (
          <Requests incoming={incoming} sent={sent} />
        ) : loaded && !friends.length ? (
          <p className="people-none">No friends yet</p>
        ) : (
          <ul className="people" aria-busy={!loaded}>
            {loaded ? (
              friends.map((f) => (
                <li key={f.id} className="person-row">
                  <Link
                    to={profilePath(f.username)}
                    className="person-link"
                    onClick={(e) => {
                      if (!plain(e)) return
                      e.preventDefault()
                      leaveFor(profilePath(f.username), e.currentTarget, onClose)
                    }}
                  >
                    <PersonFace name={f.username} url={f.avatarUrl} here={f.presence.here} />
                    <span className="person-text">
                      <strong>{f.username}</strong>
                      <PresenceLine presence={f.presence} />
                    </span>
                  </Link>
                  <PlayOrWatch friend={f} presence={f.presence} ringed onGo={onClose} />
                  <MessageButton name={f.username} onGo={onClose} />
                </li>
              ))
            ) : (
              <PeopleSkeleton />
            )}
          </ul>
        )}
      </div>
      <footer className="news-foot">
        <button className="link-btn" onClick={(e) => leaveFor('/friends', e.currentTarget, onClose)}>
          See all friends
        </button>
      </footer>
    </SideWindow>
  )
}
