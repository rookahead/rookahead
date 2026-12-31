import { useState } from 'react'
import { useAccount } from '../lib/account'
import { chatTime, isRookahead, noteStart, readChat, sentDaily, unseenMessages, useChats, type Chat } from '../lib/chat'
import { presenceOf, useOnLichess, type Presence } from '../lib/playingNow'
import { navigate } from '../lib/router'
import type { NotifyKind } from '../lib/settings'
import { leaveFor, messagesPath, PeopleGuest, PeopleSkeleton, PersonFace, PresenceLine, useFriendsHere } from './Friends'
import { Link } from './Link'
import { plain } from './Notifications'
import { MESSAGES_ICON, PLUS, SEARCH } from './PeopleIcons'
import { SideWindow, useSideWindow } from './SideWindow'
import { UnreadIcon } from './UnreadIcon'
import { WindowDialog } from './WindowDialog'

// Your chats with friends: the sidebar's window with the latest of them, and the parts its page (pages/Messages.tsx) shares.

/** Messages and games you haven't seen, how many and by id; none when you've turned them off. */
export const useUnseenMessages = (off: NotifyKind[]): { unseen: number; ids: string[] } => {
  const { chats } = useChats()
  if (off.includes('games')) return { unseen: 0, ids: [] }
  return { unseen: unseenMessages(chats), ids: chats.filter((c) => c.unseen > 0).map((c) => `${c.username} ${c.at}`) }
}

const preview = (c: Chat) => {
  if (isRookahead(c.username)) return noteStart(c.text)
  if (c.game) return c.mine ? 'You sent a game' : 'Sent you a game'
  if (sentDaily(c.text)) return c.mine ? 'You sent a daily puzzle' : 'Sent you a daily puzzle'
  return `${c.mine ? 'You: ' : ''}${c.text}`
}

export function ChatRow({ chat: c, presence, on = false, onGo }: { chat: Chat; presence: Presence; /** The one open beside the list. */ on?: boolean; onGo?: () => void }) {
  return (
    <li>
      <Link
        to={messagesPath(c.username)}
        className={`person-row chat-row ${on ? 'on' : ''} ${c.unseen ? 'new' : ''}`}
        aria-current={on ? 'page' : undefined}
        onClick={(e) => {
          if (!onGo || !plain(e)) return
          e.preventDefault()
          leaveFor(messagesPath(c.username), e.currentTarget, onGo)
        }}
      >
        <PersonFace name={c.username} url={c.avatarUrl} here={presence.here} />
        <span className="person-text">
          <strong>{c.username}</strong>
          <small>{preview(c)}</small>
        </span>
        <span className="chat-end">
          <time>{chatTime(c.at)}</time>
          {c.unseen > 0 && <b aria-label={`${c.unseen} new`}>{c.unseen > 99 ? '99+' : c.unseen}</b>}
        </span>
      </Link>
    </li>
  )
}

/** Your chats, the latest first. */
export function ChatList({ chats, loaded, open, onGo }: { chats: Chat[]; loaded: boolean; /** Whose is open, in small letters. */ open?: string; onGo?: () => void }) {
  const on = useOnLichess(chats.map((c) => c.lichess))
  if (loaded && !chats.length) return <p className="people-none">No messages yet</p>
  return (
    <ul className="people" aria-busy={!loaded}>
      {loaded ? chats.map((c) => <ChatRow key={c.username} chat={c} presence={presenceOf(c, on)} on={open === c.username.toLowerCase()} onGo={onGo} />) : <PeopleSkeleton />}
    </ul>
  )
}

/** A round plus that opens your friends in a window, to write to one. */
export function NewMessageButton() {
  const [from, setFrom] = useState<DOMRect | null>(null)
  return (
    <>
      <button className="btn line-btn round news-settings" onClick={(e) => setFrom(e.currentTarget.getBoundingClientRect())} aria-label="New message" title="New message">
        {PLUS}
      </button>
      {from && (
        <WindowDialog title="New message" className="new-message-dialog" from={from} onClose={() => setFrom(null)}>
          <PickFriend onDone={() => setFrom(null)} />
        </WindowDialog>
      )}
    </>
  )
}

export const SearchBox = ({ value, onChange, placeholder = 'Search' }: { value: string; onChange: (v: string) => void; placeholder?: string }) => (
  <label className="people-search">
    {SEARCH}
    <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} spellCheck={false} autoCapitalize="off" autoComplete="off" />
  </label>
)

function PickFriend({ onDone }: { onDone: () => void }) {
  const { friends, loaded } = useFriendsHere()
  const [find, setFind] = useState('')
  const found = friends.filter((f) => f.username.toLowerCase().includes(find.trim().toLowerCase()))
  if (loaded && !friends.length)
    return (
      <>
        <p>You can message your friends. Add one first.</p>
        <button className="btn accent-btn" onClick={(e) => leaveFor('/friends', e.currentTarget, onDone)}>
          Add a friend
        </button>
      </>
    )
  return (
    <>
      {friends.length > 5 && <SearchBox value={find} onChange={setFind} />}
      <ul className="people" aria-busy={!loaded}>
        {loaded ? (
          found.map((f) => (
            <li key={f.id}>
              <button
                className="person-row"
                onClick={(e) => {
                  // Already on Messages (a wide screen): the chat opens beside the list, and nothing has to grow.
                  if (/^\/messages/.test(location.pathname) && matchMedia('(min-width: 1141px)').matches) {
                    onDone()
                    navigate(messagesPath(f.username))
                  } else leaveFor(messagesPath(f.username), e.currentTarget, onDone)
                }}
              >
                <PersonFace name={f.username} url={f.avatarUrl} here={f.presence.here} />
                <span className="person-text">
                  <strong>{f.username}</strong>
                  <PresenceLine presence={f.presence} />
                </span>
              </button>
            </li>
          ))
        ) : (
          <PeopleSkeleton />
        )}
      </ul>
    </>
  )
}

export const MessagesGuest = () => <PeopleGuest title="Message your friends">Write to your friends and send them games.</PeopleGuest>

/** Messages in the sidebar's row of icons, with a dot while there's something new, and its window. */
export function MessagesButton({ notifyOff }: { /** What you've turned off. */ notifyOff: NotifyKind[] }) {
  const { unseen, ids } = useUnseenMessages(notifyOff)
  const { at, onClick, onClose } = useSideWindow()
  return (
    <>
      <button
        className={`icon-btn solid msg-btn ${at ? 'active' : ''}`}
        onClick={onClick}
        aria-label={unseen ? `Messages: ${unseen} new` : 'Messages'}
        aria-haspopup="dialog"
        aria-expanded={Boolean(at)}
        title="Messages"
      >
        <UnreadIcon which="messages" ids={ids} count={unseen} open={Boolean(at)}>
          {MESSAGES_ICON}
        </UnreadIcon>
      </button>
      {at && <MessagesWindow anchor={at} onClose={onClose} />}
    </>
  )
}

function MessagesWindow({ anchor, onClose }: { anchor: HTMLElement; onClose: () => void }) {
  const signedIn = useAccount().status === 'signed-in'
  const { chats, loaded } = useChats()
  if (!signedIn)
    return (
      <SideWindow anchor={anchor} title="Messages" className="people-window" onClose={onClose}>
        <MessagesGuest />
      </SideWindow>
    )
  return (
    <SideWindow anchor={anchor} title="Messages" className="people-window" action={<NewMessageButton />} onClose={onClose}>
      <div className="people-scroll">
        <ChatList chats={chats} loaded={loaded} onGo={onClose} />
      </div>
      <footer className="news-foot">
        <button className="link-btn" onClick={(e) => leaveFor('/messages', e.currentTarget, onClose)}>
          See all messages
        </button>
        {unseenMessages(chats) > 0 && (
          <button className="link-btn" onClick={() => void readChat()}>
            Mark all read
          </button>
        )}
      </footer>
    </SideWindow>
  )
}
