import { useEffect, useRef, useState } from 'react'
import { useAccount } from '../lib/account'
import { navigate } from '../lib/router'
import type { NotifyKind } from '../lib/settings'
import { keepShaken, type Shaker } from '../lib/shake'
import { useUnseenMessages } from './Messages'
import { RookBell, useUnseen } from './Notifications'
import { MESSAGES_ICON } from './PeopleIcons'
import { PlayerSearch } from './PlayerSearch'
import { UnreadIcon } from './UnreadIcon'

/** A magnifier, its lens with a glint. */
function SearchIcon() {
  return (
    <svg viewBox=".37 .37 24.27 24.27" aria-hidden>
      <path fillRule="evenodd" d="M10.6 3.4a7.2 7.2 0 1 1 0 14.4 7.2 7.2 0 0 1 0-14.4Zm0 2.7a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9Z" />
      <path d="M8 9.4a2.9 2.9 0 0 1 2.4-2.1.7.7 0 0 1 .2 1.4 1.5 1.5 0 0 0-1.3 1.1.7.7 0 0 1-1.3-.4Z" />
      <path className="home-bar-stroke" d="M16 16 19.9 19.9" />
    </svg>
  )
}

/** Opened: what's unread was seen, so it doesn't shake for it as you come back. */
function openPage(which: Shaker, ids: string[]) {
  if (ids.length) keepShaken(which, ids)
  navigate(which === 'bell' ? '/notifications' : '/messages')
}

/**
 * Phones: Home's bar's buttons, round as the board pages' top row. Search finds players (in a box near the top, clear of
 * the keyboard); Messages and the bell open their pages, each with how many are unread (UnreadIcon).
 */
export function HomeBarButtons({ notifyOff }: { /** What you've turned off in the bell. */ notifyOff: NotifyKind[] }) {
  const unseen = useUnseen(notifyOff)
  const messages = useUnseenMessages(notifyOff)
  const guest = useAccount().status !== 'signed-in'
  const [searching, setSearching] = useState(false)
  return (
    <>
      <button className="home-bar-btn" onClick={() => setSearching(true)} aria-label="Search players">
        <SearchIcon />
      </button>
      <button className="home-bar-btn" onClick={() => openPage('messages', messages.ids)} aria-label={messages.unseen ? `Messages: ${messages.unseen} new` : 'Messages'}>
        <UnreadIcon which="messages" ids={messages.ids} count={messages.unseen}>
          {MESSAGES_ICON}
        </UnreadIcon>
      </button>
      <button className="home-bar-btn" onClick={() => openPage('bell', unseen)} aria-label={unseen.length ? `Notifications: ${unseen.length} new` : 'Notifications'}>
        <UnreadIcon which="bell" ids={unseen} off={guest}>
          <RookBell />
        </UnreadIcon>
      </button>
      {searching && <SearchSheet onClose={() => setSearching(false)} />}
    </>
  )
}

function SearchSheet({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  const close = () => dialog.current?.close()
  return (
    <dialog
      ref={dialog}
      className="dialog sheet search-sheet"
      aria-label="Search players"
      onClose={() => setTimeout(onClose, 160)}
      onClick={(e) => e.target === dialog.current && close()}
    >
      <div className="sheet-inner">
        <PlayerSearch inSheet onGo={close} />
      </div>
    </dialog>
  )
}
