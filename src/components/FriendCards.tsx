import { useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useRowEdges } from '../hooks/useRowEdges'
import { useAccount } from '../lib/account'
import { unseenCount, useFriends } from '../lib/friends'
import { useRatings, type PlayerFriend } from '../lib/playerPage'
import { profilePath } from '../lib/publicProfile'
import { navigate } from '../lib/router'
import { TILE_ICON } from '../pages/profile/Dashboard'
import { Face } from './DefaultFace'
import { MessageButton, PartDialog, PersonFace, PlayOrWatch, PresenceLine, useFriendsHere, type FriendHere } from './Friends'
import { MenuButton } from './GearMenu'
import { Link } from './Link'
import { BLOCK, DOTS, PERSON, UNFRIEND } from './PeopleIcons'
import { Skel } from './Skeleton'

// Friends as cards: yours, with what you can do with each (your profile and the Friends page), and someone else's, with
// the way to theirs (their profile).

const Rating = ({ rating }: Pick<PlayerFriend, 'rating'>) => (
  <span className="friend-card-rating">
    {rating && (
      <>
        <svg viewBox={TILE_ICON[rating.icon][1]} role="img" aria-label={rating.icon}>
          <path d={TILE_ICON[rating.icon][0]} />
        </svg>
        {rating.value}
      </>
    )}
  </span>
)

/** One of someone's friends: the card is the way to their profile. */
export const TheirFriendCard = ({ friend: f }: { friend: PlayerFriend }) => (
  <Link to={profilePath(f.username)} className="friend-card">
    <span className="user-avatar" aria-hidden>
      <Face url={f.avatarUrl} name={f.username} />
    </span>
    <strong>{f.username}</strong>
    <Rating rating={f.rating} />
    <span className="friend-card-go">View profile</span>
  </Link>
)

export type RatedFriend = FriendHere & Pick<PlayerFriend, 'rating'>

/** Your friends, whoever's around first, each with a rating. */
export function useRatedFriends() {
  const here = useFriendsHere()
  const { friends } = here
  const rated = useRatings(useMemo(() => friends.map((f): RatedFriend => ({ ...f, rating: f.puzzles === null ? null : { icon: 'puzzles', value: f.puzzles } })), [friends]))
  return { ...here, friends: rated }
}

/** One of yours: whether they're around, their rating, playing them (or watching), writing to them, and the rest behind the dots. */
export function MyFriendCard({ friend: f }: { friend: RatedFriend }) {
  const [asking, setAsking] = useState<'remove' | 'block' | null>(null)
  return (
    <article className="friend-card mine">
      <MenuButton
        className="person-btn dots"
        name={`More about ${f.username}`}
        icon={DOTS}
        rows={[
          { label: 'View profile', icon: PERSON, onClick: () => navigate(profilePath(f.username)) },
          { label: 'Remove friend', icon: UNFRIEND, onClick: () => setAsking('remove') },
          { label: 'Block', icon: BLOCK, onClick: () => setAsking('block') },
        ]}
      />
      <Link to={profilePath(f.username)} className="friend-card-who">
        <PersonFace name={f.username} url={f.avatarUrl} here={f.presence.here} />
        <strong>{f.username}</strong>
        <PresenceLine presence={f.presence} />
      </Link>
      <Rating rating={f.rating} />
      <div className="friend-card-do">
        <PlayOrWatch friend={f} presence={f.presence} words />
        {/* Nothing to play them on: writing to them has the row. */}
        <MessageButton name={f.username} words={!f.lichess} />
      </div>
      {asking && <PartDialog kind={asking} name={f.username} friendship={f.id} onClose={() => setAsking(null)} />}
    </article>
  )
}

/** Until the list is in. */
export const FriendCardSkeletons = ({ cards = 4 }: { cards?: number }) => (
  <>
    {Array.from({ length: cards }, (_, i) => (
      <li key={i}>
        <div className="friend-card mine">
          <Skel w="68px" h="68px" className="friend-card-skel" />
          <Skel w="90px" h="14px" />
          <div className="friend-card-do">
            <Skel w="100%" h="40px" />
          </div>
        </div>
      </li>
    ))}
  </>
)

/** A heading with a count and the way to all of them, then the cards in a row you swipe or step through. */
export function FriendStrip({ count, badge, all, none, children, cards, first }: { count: number; badge?: ReactNode; all?: ReactNode; /** What it says with no cards. */ none: string; children: ReactNode; /** How many. */ cards: number; /** Who's first in the row. */ first?: string }) {
  const head = useId()
  const row = useRef<HTMLUListElement>(null)
  const edges = useRowEdges(row, cards)
  // Someone new in front (they've started a game): the row shows them, where the browser would keep to who was first.
  useLayoutEffect(() => {
    if (row.current) row.current.scrollLeft = 0
  }, [first])
  const step = (dir: 1 | -1) => row.current?.scrollBy({ left: dir * row.current.clientWidth * 0.8, behavior: 'smooth' })
  return (
    <section className="lstrip friend-strip" aria-labelledby={head}>
      <header className="lstrip-head">
        <h2 id={head}>Friends</h2>
        {count > 0 && <span className="friend-count">{count}</span>}
        {badge}
        {all}
      </header>
      {cards ? (
        <div className={`lstrip-view ${edges.className}`}>
          <ul className="lstrip-row" ref={row}>
            {children}
          </ul>
          {edges.left && (
            <button className="lstrip-arrow left" onClick={() => step(-1)} aria-label="Earlier friends">
              <svg viewBox="0 0 24 24" aria-hidden>
                <path d="M15 5l-7 7 7 7" />
              </svg>
            </button>
          )}
          {edges.right && (
            <button className="lstrip-arrow right" onClick={() => step(1)} aria-label="More friends">
              <svg viewBox="0 0 24 24" aria-hidden>
                <path d="M9 5l7 7-7 7" />
              </svg>
            </button>
          )}
        </div>
      ) : (
        <p className="home-card friend-none">{none}</p>
      )}
    </section>
  )
}

/** As many as your profile shows: the rest are on the Friends page. */
const SHOWN = 12

/** Your friends on your profile. */
export function MyFriends() {
  const { status } = useAccount()
  const { friends, loaded } = useRatedFriends()
  const unseen = unseenCount(useFriends())
  if (status !== 'signed-in') return null
  return (
    <FriendStrip
      count={friends.length}
      badge={
        unseen > 0 && (
          <span className="pf-unseen" aria-label={`${unseen} new`}>
            {unseen}
          </span>
        )
      }
      all={
        <Link to="/friends" className="link-btn see-all">
          {loaded && !friends.length ? 'Add a friend' : 'All'} ›
        </Link>
      }
      none="No friends yet"
      cards={loaded ? Math.min(friends.length, SHOWN) : 3}
      first={friends[0]?.username}
    >
      {loaded ? (
        friends.slice(0, SHOWN).map((f) => (
          <li key={f.id}>
            <MyFriendCard friend={f} />
          </li>
        ))
      ) : (
        <FriendCardSkeletons cards={3} />
      )}
    </FriendStrip>
  )
}
