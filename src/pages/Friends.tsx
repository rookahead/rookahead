import { useState } from 'react'
import { AddFriendButton, AddFriendForm, FriendsGuest, FriendTabs, Requests } from '../components/Friends'
import { FriendCardSkeletons, MyFriendCard, useRatedFriends } from '../components/FriendCards'
import { PageHeader } from '../components/PageHeader'
import { Ranking, SpanTabs, YourXp } from '../components/Players'
import { EarnXp } from '../components/Xp'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { useAccount } from '../lib/account'
import { usePlayers } from '../lib/players'
import { navigate } from '../lib/router'
import type { XpSpan } from '../lib/xp'

/**
 * All your friends (/friends), a card each, whoever's around first; beside them, adding one and the requests. And
 * everyone (/leaderboard), ranked by XP, beside yours and what earns it. On a phone they're one page, the requests and the
 * leaderboard its tabs.
 */
export function FriendsPage({ leaderboard }: { /** /leaderboard. */ leaderboard: boolean }) {
  const phone = useMediaQuery('(max-width: 1140px)')
  if (leaderboard && !phone) return <LeaderboardPage />
  return <YourFriends phone={phone} leaderboard={leaderboard} />
}

function LeaderboardPage() {
  const list = usePlayers()
  const [span, setSpan] = useState<XpSpan>('week')
  return (
    <div className="home-page">
      <main className="profile friends-page players-page">
        <div className="players-head">
          <h1>Leaderboard</h1>
          <SpanTabs span={span} onSpan={setSpan} />
        </div>
        <Ranking list={list} span={span} />
        <div className="friends-side">
          <YourXp list={list} span={span} />
          <EarnXp />
        </div>
      </main>
    </div>
  )
}

/** A phone's Leaderboard tab. */
function LeaderboardTab() {
  const list = usePlayers()
  const [span, setSpan] = useState<XpSpan>('week')
  return (
    <div className="players-tab">
      <YourXp list={list} span={span} />
      <SpanTabs span={span} onSpan={setSpan} />
      <Ranking list={list} span={span} />
      <EarnXp />
    </div>
  )
}

function YourFriends({ phone, leaderboard }: { phone: boolean; leaderboard: boolean }) {
  const { status } = useAccount()
  const { friends, incoming, sent, loaded } = useRatedFriends()
  const [own, setOwn] = useState<'friends' | 'requests'>(incoming.length ? 'requests' : 'friends')
  const tab = leaderboard ? 'leaderboard' : own
  const guest = status === 'guest'
  // The leaderboard has an address of its own; going between the tabs adds no steps to Back.
  const onTab = (t: typeof tab) => {
    if (t !== 'leaderboard') setOwn(t)
    if ((t === 'leaderboard') !== leaderboard) navigate(t === 'leaderboard' ? '/leaderboard' : '/friends', { replace: true })
  }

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
      <PageHeader phoneOnly back="/profile" phoneTitle="Friends">
        {!guest && <AddFriendButton />}
      </PageHeader>
      <main className={`profile friends-page ${guest ? 'guest' : ''}`}>
        {!phone && (
          <h1>
            Friends {friends.length > 0 && <span>{friends.length}</span>}
          </h1>
        )}
        {phone && <FriendTabs tab={tab} waiting={incoming.length} leaderboard guest={guest} onTab={onTab} />}
        {tab === 'leaderboard' ? (
          <LeaderboardTab />
        ) : phone && !guest && tab === 'requests' ? (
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
