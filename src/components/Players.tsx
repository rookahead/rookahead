import { useEffect, useState, type ReactNode } from 'react'
import { ACCOUNTS_ENABLED, openAccountPage, useAccount } from '../lib/account'
import { BADGE_KINDS, BADGE_NAME, canClaim, claimFounder, FOUNDER_DAYS, joinTesters, refreshBadges, TESTER_DAYS, useMyBadges, type BadgeKind } from '../lib/badges'
import { acceptFriend, requestFriend, useFriends, type Friend } from '../lib/friends'
import { inApp } from '../lib/install'
import type { Presence } from '../lib/playingNow'
import { useRatings } from '../lib/playerPage'
import type { ListedPlayer, PlayerList } from '../lib/players'
import { profilePath } from '../lib/publicProfile'
import { BadgeMark, Badges } from './BadgeMark'
import { CardRating } from './FriendCards'
import { PersonFace, PlayOrWatch, RESULT, useFriendsHere } from './Friends'
import { Link } from './Link'
import { TICK } from './PeopleIcons'
import { Skel } from './Skeleton'
import { TestAppSteps } from './TestApp'

// Players: everyone whose profile is public, to find someone to add or play. Its page (pages/Friends.tsx) is Friends'
// third tab on a phone.

const JOINED = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' })
const ACTIVE = { today: 'Active today', week: 'Active this week' }
const AWAY: Presence = { text: '', here: false, game: null }

/** Adding them, or where that stands. */
function AddOrStanding({ name, friend: f, own, waiting, onError }: { name: string; friend: Friend | undefined; own: boolean; waiting: boolean; onError: (error: string | null) => void }) {
  const guest = useAccount().status === 'guest'
  const [busy, setBusy] = useState(false)
  if (own) return <span className="player-standing">You</span>
  if (f?.status === 'accepted') return <span className="player-standing">Friends</span>
  if (f && !f.incoming) return <span className="player-standing">Request sent</span>
  const add = async () => {
    if (guest) return openAccountPage('signup')
    setBusy(true)
    onError(null)
    if (f) {
      if (!(await acceptFriend(f.id))) onError('Couldn’t accept it. Try again.')
    } else {
      const r = await requestFriend(name)
      if (r !== 'sent' && r !== 'accepted' && r !== 'already') onError(RESULT[r])
    }
    setBusy(false)
  }
  return (
    // Not known yet whether you're friends: its place is kept, so nothing moves.
    <button className={`btn player-add ${waiting ? 'waiting' : ''}`} disabled={busy || waiting} onClick={() => void add()} aria-label={f ? `Accept ${name}’s request` : `Add ${name} as a friend`}>
      {f ? 'Accept' : 'Add friend'}
    </button>
  )
}

function PlayerRow({ player: p, friend, presence, own, waiting }: { player: ListedPlayer; friend: Friend | undefined; /** A friend's. */ presence: Presence | undefined; own: boolean; waiting: boolean }) {
  const [error, setError] = useState<string | null>(null)
  const isFriend = friend?.status === 'accepted'
  return (
    <li className="player-row">
      <Link to={profilePath(p.username)} className="player-link">
        <PersonFace name={p.username} url={p.avatarUrl} here={presence?.here} />
        <span className="person-text">
          <span className="player-name">
            <strong>{p.username}</strong>
            <Badges badges={p.badges} small />
          </span>
          {error ? (
            <small className="bad" role="alert">
              {error}
            </small>
          ) : (
            // A friend sees when; anyone else only whether it was today or this week, as the profile shows.
            <small className={presence?.here && !presence.game ? 'here' : ''}>{presence?.text ?? (p.active ? ACTIVE[p.active] : `Joined ${JOINED.format(p.joined)}`)}</small>
          )}
        </span>
      </Link>
      <CardRating rating={p.rating} />
      {ACCOUNTS_ENABLED && <AddOrStanding name={p.username} friend={friend} own={own} waiting={waiting} onError={setError} />}
      {/* Online games are Lichess's: a friend without an account there can be asked to connect one. */}
      <span className="player-play">{!own && (p.lichess || isFriend) && <PlayOrWatch friend={p} presence={presence ?? AWAY} ringed />}</span>
    </li>
  )
}

/** The list, your friends who are around now first. */
export function PlayerRows({ list }: { list: PlayerList | undefined | false }) {
  const { status, username } = useAccount()
  const { friends: all, loaded } = useFriends()
  const { friends: here } = useFriendsHere()
  const players = useRatings(list ? list.players : NOBODY)
  if (list === false) return <p className="home-card friend-none">Couldn’t load the players. Check your connection and open the page again.</p>
  const low = (name: string) => name.toLowerCase()
  const presences = new Map(here.map((f) => [low(f.username), f.presence]))
  const around = (p: ListedPlayer) => (presences.get(low(p.username))?.here ? 1 : 0)
  return (
    <ul className="home-card player-rows" aria-label="Players" aria-busy={!list}>
      {list
        ? [...players]
            .sort((a, b) => around(b) - around(a))
            .map((p) => (
              <PlayerRow
                key={p.username}
                player={p}
                friend={all.find((f) => low(f.username) === low(p.username))}
                presence={presences.get(low(p.username))}
                own={Boolean(username) && low(username!) === low(p.username)}
                waiting={status === 'loading' || (status === 'signed-in' && !loaded)}
              />
            ))
        : Array.from({ length: 8 }, (_, i) => (
            <li key={i} className="player-row">
              <span className="player-link">
                <span className="person-face">
                  <Skel w="var(--face)" h="var(--face)" />
                </span>
                <span className="person-text">
                  <Skel w="130px" h="14px" />
                  <Skel w="80px" h="11px" />
                </span>
              </span>
            </li>
          ))}
    </ul>
  )
}
const NOBODY: ListedPlayer[] = []

const HOW = { founder: `The first 100 to play on ${FOUNDER_DAYS} days`, tester: `Test the Android app for ${TESTER_DAYS} days`, bug: 'Report a bug we fix' }

/** The badges there are, what each is for and where you stand with it: Claim, Join, the day you're on, or a tick. */
export function BadgesCard({ left: listed }: { /** Founding members there's still room for, as the list has it; null until it's known. */ left: number | null }) {
  const { status } = useAccount()
  const guest = status === 'guest'
  const mine = useMyBadges()
  const [testing, setTesting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<BadgeKind | null>(null)
  useEffect(() => void refreshBadges(), [])
  const left = listed ?? mine?.left ?? null
  const act = async (kind: BadgeKind, go: () => Promise<boolean>) => {
    setBusy(true)
    setFailed((await go()) ? null : kind)
    setBusy(false)
  }
  const button = (words: string, go: () => void) => (
    <button className="btn small accent-btn" disabled={busy} onClick={guest ? () => openAccountPage('signup') : go}>
      {words}
    </button>
  )
  const standing: Record<BadgeKind, ReactNode> = {
    founder: left === 0 ? null : guest || canClaim(mine) ? button('Claim', () => void act('founder', claimFounder)) : mine && <b>{`Day ${mine.days} of ${FOUNDER_DAYS}`}</b>,
    tester:
      guest || (mine && !mine.tester)
        ? button('Join', () => (inApp() ? void act('tester', joinTesters) : setTesting(true)))
        : mine?.tester && <b>{mine.tester.open ? `Open the app to ${mine.tester.day ? 'finish' : 'start'}` : `Day ${mine.tester.day} of ${TESTER_DAYS}`}</b>,
    bug: null,
  }
  return (
    <>
      <section className="home-card badges-card" aria-labelledby="badges-head">
        <h2 id="badges-head">Badges</h2>
        <ul>
          {BADGE_KINDS.map((kind) => {
            const own = mine?.badges.find((b) => b.kind === kind)
            return (
              <li key={kind}>
                <BadgeMark badge={own ?? { kind, no: null }} />
                <span>
                  <strong>
                    {BADGE_NAME[kind]}
                    {own && (
                      <i role="img" aria-label="Yours" title="Yours">
                        {TICK}
                      </i>
                    )}
                  </strong>
                  <small>{HOW[kind]}</small>
                  {ACCOUNTS_ENABLED && (
                    <span className="badge-standing">
                      {!own && standing[kind]}
                      {kind === 'founder' && left !== null && <small>{left ? `${left} left` : 'All taken'}</small>}
                    </span>
                  )}
                  {failed === kind && (
                    <small className="bad" role="alert">
                      Couldn’t do it. Try again.
                    </small>
                  )}
                </span>
              </li>
            )
          })}
        </ul>
      </section>
      {testing && <TestAppSteps onClose={() => setTesting(false)} />}
    </>
  )
}
