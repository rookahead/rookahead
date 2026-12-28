import { useAccount } from '../lib/account'
import { useMyXp } from '../lib/myXp'
import { PERSON } from '../lib/nav'
import { levelAt } from '../lib/xp'
import { isPhoto } from './DefaultFace'
import { NavItemIcon } from './Sidebar'
import { AvatarFace } from './UserCard'

/** You, as beside a board: your photo, or your name's initial, with your level in a round chip at the corner. A guest is a person, with no level. */
export function YouFace() {
  const { status, account, avatarUrl, username } = useAccount()
  const xp = useMyXp()
  const photo = isPhoto(avatarUrl)
  const initial = (username ?? account?.name)?.trim()[0]?.toUpperCase()
  return (
    <span className="you-face">
      <span className={`player-avatar ${photo ? '' : 'white'}`} aria-hidden>
        {photo ? <AvatarFace account={account} /> : (initial ?? (status === 'guest' && <NavItemIcon item={PERSON} />))}
      </span>
      {xp != null && (
        <span className="you-level" aria-hidden>
          {levelAt(xp).level}
        </span>
      )}
    </span>
  )
}
