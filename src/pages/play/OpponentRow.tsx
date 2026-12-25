import { useState } from 'react'
import { PersonFace, PresenceLine, useFriendsHere } from '../../components/Friends'
import { LichessLogo } from '../../components/LichessLogo'
import { LINK } from '../../components/PeopleIcons'
import { PlayFriendWindow } from '../../components/PlayFriendWindow'

/** Who a friend's game is with: your friend (`mate`), someone by their Lichess username, or nobody yet, so by link.
 * It opens the window Home's Play a friend does; `onChosen` once that has shut, for Play to take its pick (takeFriendAsk). */
export function OpponentRow({ name, mate, avatarUrl, onChosen }: { name: string; mate: boolean; avatarUrl: string | null; onChosen: () => void }) {
  const { friends } = useFriendsHere()
  const [choosing, setChoosing] = useState(false)
  const shut = () => {
    setChoosing(false)
    onChosen()
  }
  const presence = mate ? friends.find((f) => f.username === name)?.presence : undefined
  return (
    <>
      <button className="play-time play-who" aria-label={`Opponent: ${name || 'Invite by link'}. Change`} aria-haspopup="dialog" onClick={() => setChoosing(true)}>
        {mate ? (
          <PersonFace name={name} url={avatarUrl} here={presence?.here} />
        ) : (
          <span className="person-face" aria-hidden>
            <span className={`user-avatar ${name ? 'on-lichess' : 'link'}`}>{name ? <LichessLogo /> : LINK}</span>
          </span>
        )}
        <span className="person-text">
          <strong>{name || 'Invite by link'}</strong>
          {presence ? <PresenceLine presence={presence} /> : name && !mate && <small>Lichess username</small>}
        </span>
        <svg className="play-time-chevron" viewBox="0 0 24 24" aria-hidden>
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {choosing && <PlayFriendWindow onClose={shut} />}
    </>
  )
}
