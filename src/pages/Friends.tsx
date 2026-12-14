import { useMemo, useState } from 'react'
import { AddFriendButton, AddFriendForm, FriendsGuest, FriendTabs, MessageButton, PartDialog, PeopleSkeleton, PersonFace, PlayOrWatch, PresenceLine, Requests, useFriendsHere, type FriendHere } from '../components/Friends'
import { MenuButton } from '../components/GearMenu'
import { Link } from '../components/Link'
import { PageHeader } from '../components/PageHeader'
import { BLOCK, DOTS, PERSON, UNFRIEND } from '../components/PeopleIcons'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { useAccount } from '../lib/account'
import { useRatings, type PlayerFriend } from '../lib/playerPage'
import { profilePath } from '../lib/publicProfile'
import { navigate } from '../lib/router'
import { TILE_ICON } from './profile/Dashboard'

/** All your friends (/friends): who's around, their rating, and what you can do with them; beside them, adding one and the requests. On a phone, the requests are a tab. */
export function FriendsPage() {
  const phone = useMediaQuery('(max-width: 1140px)')
  const { status } = useAccount()
  const { friends, incoming, sent, loaded } = useFriendsHere()
  const [tab, setTab] = useState<'friends' | 'requests'>(incoming.length ? 'requests' : 'friends')
  const rated = useRatings(useMemo(() => friends.map((f) => ({ ...f, rating: f.puzzles === null ? null : ({ icon: 'puzzles', value: f.puzzles } as PlayerFriend['rating']) })), [friends]))
  const [asking, setAsking] = useState<{ kind: 'remove' | 'block'; friend: FriendHere } | null>(null)
  const guest = status === 'guest'

  const list = guest ? (
    <FriendsGuest />
  ) : loaded && !friends.length ? (
    <p className="people-none">No friends yet</p>
  ) : (
    <ul className="people big" aria-busy={!loaded}>
      {loaded ? (
        rated.map((f) => (
          <li key={f.id} className="person-row">
            <Link to={profilePath(f.username)} className="person-link">
              <PersonFace name={f.username} url={f.avatarUrl} here={f.presence.here} />
              <span className="person-text">
                <strong>{f.username}</strong>
                <PresenceLine presence={f.presence} />
              </span>
            </Link>
            {!phone && (
              <span className="person-rating">
                {f.rating && (
                  <>
                    <svg viewBox={TILE_ICON[f.rating.icon][1]} role="img" aria-label={f.rating.icon}>
                      <path d={TILE_ICON[f.rating.icon][0]} />
                    </svg>
                    {f.rating.value}
                  </>
                )}
              </span>
            )}
            <PlayOrWatch friend={f} presence={f.presence} words={!phone} />
            <MessageButton name={f.username} />
            <MenuButton
              className="person-btn dots"
              name={`More about ${f.username}`}
              icon={DOTS}
              rows={[
                { label: 'View profile', icon: PERSON, onClick: () => navigate(profilePath(f.username)) },
                { label: 'Remove friend', icon: UNFRIEND, onClick: () => setAsking({ kind: 'remove', friend: f }) },
                { label: 'Block', icon: BLOCK, onClick: () => setAsking({ kind: 'block', friend: f }) },
              ]}
            />
          </li>
        ))
      ) : (
        <PeopleSkeleton rows={5} />
      )}
    </ul>
  )

  return (
    <div className="home-page">
      <PageHeader phoneOnly back="/profile" phoneTitle="Friends">
        {!guest && <AddFriendButton />}
      </PageHeader>
      <main className={`profile friends-page ${guest ? 'guest' : ''}`}>
        {!phone && (
          <h1>
            Friends {friends.length > 0 && <span>{friends.length}</span>}
          </h1>
        )}
        <section className="home-card people-card" aria-label="Friends">
          {phone && !guest && <FriendTabs tab={tab} waiting={incoming.length} onTab={setTab} />}
          {phone && !guest && tab === 'requests' ? <Requests incoming={incoming} sent={sent} /> : list}
        </section>
        {!phone && !guest && (
          <div className="friends-side">
            <section className="home-card">
              <h2>Add a friend</h2>
              <AddFriendForm />
            </section>
            <section className="home-card">
              <h2>Requests</h2>
              <Requests incoming={incoming} sent={sent} />
            </section>
          </div>
        )}
      </main>
      {asking && <PartDialog kind={asking.kind} name={asking.friend.username} friendship={asking.friend.id} onClose={() => setAsking(null)} />}
    </div>
  )
}
