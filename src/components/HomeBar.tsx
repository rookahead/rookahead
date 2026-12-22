import { useEffect, useRef, useState } from 'react'
import { navigate } from '../lib/router'
import type { NotifyKind } from '../lib/settings'
import { useUnseenMessages } from './Messages'
import { RookBell, useUnseen } from './Notifications'
import { MESSAGES_ICON } from './PeopleIcons'
import { PlayerSearch } from './PlayerSearch'
import { Flame } from './PuzzleIcons'

/** Your visit streak, days in a row you've opened Rookahead (today counts): a green flame and the number. */
export function StreakCount({ days }: { days: number }) {
  return (
    <span className="home-streak-count" role="img" title={`${days}-day streak: days in a row you've opened Rookahead`} aria-label={`Streak: ${days} ${days === 1 ? 'day' : 'days'} in a row`}>
      <Flame size={26} />
      <b>{days}</b>
    </span>
  )
}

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

/**
 * Phones: Home's bar's buttons, round as the board pages' top row. Search finds players (in a box near the top, clear of
 * the keyboard); Messages and the bell open their pages, each with a dot while there's something new.
 */
export function HomeBarButtons({ notifyOff }: { /** What you've turned off in the bell. */ notifyOff: NotifyKind[] }) {
  const unseen = useUnseen(notifyOff)
  const messages = useUnseenMessages(notifyOff)
  const [searching, setSearching] = useState(false)
  return (
    <>
      <button className="home-bar-btn" onClick={() => setSearching(true)} aria-label="Search players">
        <SearchIcon />
      </button>
      <button className="home-bar-btn" onClick={() => navigate('/messages')} aria-label={messages ? `Messages: ${messages} new` : 'Messages'}>
        {MESSAGES_ICON}
        {messages > 0 && <i className="home-bar-dot" />}
      </button>
      <button className="home-bar-btn" onClick={() => navigate('/notifications')} aria-label={unseen ? `Notifications: ${unseen} new` : 'Notifications'}>
        <RookBell />
        {unseen > 0 && <i className="home-bar-dot" />}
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
