import { useState } from 'react'
import { useAccount } from '../lib/account'
import type { Presence } from '../lib/playingNow'
import { askForFriend } from '../lib/onlineSetup'
import { usePlayers } from '../lib/players'
import { profilePath } from '../lib/publicProfile'
import { AddFriendForm, FriendsGuest, leaveFor, PeopleSkeleton, PersonFace, PlayOrWatch, PresenceLine, useFriendsHere } from './Friends'
import { LichessLogo } from './LichessLogo'
import { Link } from './Link'
import { SearchBox } from './Messages'
import { plain } from './Notifications'
import { LINK } from './PeopleIcons'
import { WindowDialog } from './WindowDialog'

const AWAY: Presence = { text: '', here: false, game: null }
/** How many players who aren't your friends a search shows. */
const FOUND = 6
/** What a Lichess username can be. */
const ON_LICHESS = /^[a-z0-9][\w-]{1,29}$/i

interface Someone {
  username: string
  avatarUrl: string | null
  lichess: string | null
}

function PersonRow({ who, presence, onGo }: { who: Someone; presence?: Presence; onGo: () => void }) {
  return (
    <li className="person-row">
      <Link
        to={profilePath(who.username)}
        className="person-link"
        onClick={(e) => {
          if (!plain(e)) return
          e.preventDefault()
          leaveFor(profilePath(who.username), e.currentTarget, onGo)
        }}
      >
        <PersonFace name={who.username} url={who.avatarUrl} here={presence?.here} />
        <span className="person-text">
          <strong>{who.username}</strong>
          {presence && <PresenceLine presence={presence} />}
        </span>
      </Link>
      {/* A friend is played here; anyone else on Lichess, if they're there. */}
      {(presence || who.lichess) && <PlayOrWatch friend={who} presence={presence ?? AWAY} bare onGo={onGo} />}
    </li>
  )
}

/** Who to play: your friends, whoever's around first, or anyone you search for. Play goes on to the time and the rest. */
export function PlayFriendWindow({ from, onClose }: { from?: DOMRect; onClose: () => void }) {
  const { status, username } = useAccount()
  const { friends, loaded } = useFriendsHere()
  const [find, setFind] = useState('')
  const [adding, setAdding] = useState(false)
  const typed = find.trim().replace(/^@/, '')
  const q = typed.toLowerCase()
  const players = usePlayers(q !== '')
  const has = (p: Someone) => p.username.toLowerCase().includes(q)
  const mine = friends.filter(has)
  const known = new Set([...friends.map((f) => f.username.toLowerCase()), username?.toLowerCase()])
  const others = q && players ? players.filter((p) => has(p) && !p.hidden && !known.has(p.username.toLowerCase())).slice(0, FOUND) : []
  // Somebody only on Lichess can still be played by their username there.
  const listed = [...mine, ...others].some((p) => p.username.toLowerCase() === q || p.lichess?.toLowerCase() === q)
  const lichess = ON_LICHESS.test(typed) && !listed ? typed : null
  const guest = status === 'guest'

  let body
  if (q)
    body = (
      <ul className="people">
        {mine.map((f) => (
          <PersonRow key={f.username} who={f} presence={f.presence} onGo={onClose} />
        ))}
        {others.map((p) => (
          <PersonRow key={p.username} who={p} onGo={onClose} />
        ))}
        {lichess && (
          <li className="person-row">
            <span className="person-link">
              <span className="person-face" aria-hidden>
                <span className="user-avatar on-lichess">
                  <LichessLogo />
                </span>
              </span>
              <span className="person-text">
                <strong>{lichess}</strong>
                <small>Lichess username</small>
              </span>
            </span>
            <PlayOrWatch friend={{ username: lichess, lichess }} presence={AWAY} bare onGo={onClose} />
          </li>
        )}
      </ul>
    )
  else if (guest) body = <FriendsGuest />
  else if (loaded && !friends.length)
    body = adding ? (
      <AddFriendForm />
    ) : (
      <div className="play-friend-none">
        <p>No friends yet</p>
        <button className="btn line-btn" onClick={() => setAdding(true)}>
          Add a friend
        </button>
      </div>
    )
  else
    body = (
      <ul className="people" aria-busy={!loaded}>
        {loaded ? friends.map((f) => <PersonRow key={f.id} who={f} presence={f.presence} onGo={onClose} />) : <PeopleSkeleton />}
      </ul>
    )

  return (
    <WindowDialog title="Play a friend" className="play-friend-dialog" from={from} onClose={onClose}>
      <SearchBox value={find} onChange={setFind} placeholder="Search players" />
      {!guest && !q && (
        <button
          className="btn play-friend-link"
          onClick={(e) => {
            askForFriend({})
            leaveFor('/play/friend', e.currentTarget, onClose)
          }}
        >
          {LINK}
          Invite by link
        </button>
      )}
      {body}
    </WindowDialog>
  )
}
