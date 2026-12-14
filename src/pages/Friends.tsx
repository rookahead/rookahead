import { useState } from 'react'
import { AddFriendButton, AddFriendForm, FriendsGuest, FriendTabs, Requests } from '../components/Friends'
import { FriendCardSkeletons, MyFriendCard, useRatedFriends } from '../components/FriendCards'
import { PageHeader } from '../components/PageHeader'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { useAccount } from '../lib/account'

/** All your friends (/friends), a card each, whoever's around first; beside them, adding one and the requests. On a phone, the requests are a tab. */
export function FriendsPage() {
  const phone = useMediaQuery('(max-width: 1140px)')
  const { status } = useAccount()
  const { friends, incoming, sent, loaded } = useRatedFriends()
  const [tab, setTab] = useState<'friends' | 'requests'>(incoming.length ? 'requests' : 'friends')
  const guest = status === 'guest'

  const list = guest ? (
    <section className="home-card people-card">
      <FriendsGuest />
    </section>
  ) : loaded && !friends.length ? (
    <p className="home-card friend-none">No friends yet</p>
  ) : (
    <ul className="friend-grid" aria-label="Friends" aria-busy={!loaded}>
      {loaded ? (
        friends.map((f) => (
          <li key={f.id}>
            <MyFriendCard friend={f} />
          </li>
        ))
      ) : (
        <FriendCardSkeletons />
      )}
    </ul>
  )

  return (
    <div className="home-page">
      <PageHeader phoneOnly centred back="/profile" phoneTitle="Friends">
        {!guest && <AddFriendButton />}
      </PageHeader>
      <main className={`profile friends-page ${guest ? 'guest' : ''}`}>
        {!phone && (
          <h1>
            Friends {friends.length > 0 && <span>{friends.length}</span>}
          </h1>
        )}
        {phone && !guest && <FriendTabs tab={tab} waiting={incoming.length} onTab={setTab} />}
        {phone && !guest && tab === 'requests' ? (
          <section className="home-card people-card" aria-label="Requests">
            <Requests incoming={incoming} sent={sent} />
          </section>
        ) : (
          list
        )}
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
    </div>
  )
}
