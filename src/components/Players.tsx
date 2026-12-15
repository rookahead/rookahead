import { useState } from 'react'
import { ACCOUNTS_ENABLED, openAccountPage, useAccount } from '../lib/account'
import { acceptFriend, requestFriend, useFriends, type Friend } from '../lib/friends'
import type { Presence } from '../lib/playingNow'
import type { ListedPlayer } from '../lib/players'
import { profilePath } from '../lib/publicProfile'
import { levelAt, ranked, XP_A_DAY, XP_FOR, type XpSpan } from '../lib/xp'
import { Badges } from './BadgeMark'
import { PersonFace, PlayOrWatch, RESULT, useFriendsHere } from './Friends'
import { Link } from './Link'
import { PillTabs } from './PillTabs'
import { Skel } from './Skeleton'

// Players: everyone whose profile is public, ranked by the XP they've earned this week or this month. The first three
// stand on rook towers, the rest are a row each. Its page (pages/Friends.tsx) is Friends' third tab on a phone.

/** undefined: on its way; false: it couldn't be had. */
type List = ListedPlayer[] | undefined | false

const JOINED = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' })
const ACTIVE = { today: 'Active today', week: 'Active this week' }
const AWAY: Presence = { text: '', here: false, game: null }
const SPANS: [XpSpan, string][] = [
  ['week', 'This week'],
  ['month', 'This month'],
]
const num = (n: number) => n.toLocaleString('en-US')
const same = (a: string | null | undefined, b: string) => a?.toLowerCase() === b.toLowerCase()

export const SpanTabs = ({ span, onSpan }: { span: XpSpan; onSpan: (span: XpSpan) => void }) => <PillTabs className="xp-tabs" label="Ranking" value={span} options={SPANS} onChange={onSpan} />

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

interface RowProps {
  player: ListedPlayer
  /** null: nothing earned in the span. */
  place: number | null
  points: number
  friend: Friend | undefined
  /** A friend's. */
  presence: Presence | undefined
  own: boolean
  waiting: boolean
}

function PlayerRow({ player: p, place, points, friend, presence, own, waiting }: RowProps) {
  const [error, setError] = useState<string | null>(null)
  const isFriend = friend?.status === 'accepted'
  return (
    <li className={`player-row ${own ? 'own' : ''}`}>
      <span className="player-place">{place ?? '–'}</span>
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
            <small>
              <b>Level {levelAt(p.xp.total).level}</b>
              {/* A friend sees when; anyone else only whether it was today or this week, as the profile shows. */}
              <span className={presence?.here && !presence.game ? 'here' : ''}>{presence?.text ?? (p.active ? ACTIVE[p.active] : `Joined ${JOINED.format(p.joined)}`)}</span>
            </small>
          )}
        </span>
      </Link>
      <span className="player-xp">
        {points > 0 && (
          <>
            <b>{num(points)}</b> XP
          </>
        )}
      </span>
      {ACCOUNTS_ENABLED && <AddOrStanding name={p.username} friend={friend} own={own} waiting={waiting} onError={setError} />}
      {/* Online games are Lichess's: a friend without an account there can be asked to connect one. */}
      <span className="player-play">{!own && (p.lichess || isFriend) && <PlayOrWatch friend={p} presence={presence ?? AWAY} ringed />}</span>
    </li>
  )
}

/** The wall's battlements, the logo rook's. */
const BATTLEMENTS = 'M0 15V0H20V8H40V0H60V8H80V0H100V15Z'

/** One of the first three on their tower. Nobody there yet: the tower waits. */
function Tower({ player: p, place, points, here, own, asking }: { player: ListedPlayer | undefined; place: 1 | 2 | 3; points: number; here: boolean; own: boolean; asking: boolean }) {
  const wall = (
    <span className="tower-wall">
      <svg viewBox="0 0 100 14" preserveAspectRatio="none" aria-hidden>
        <path d={BATTLEMENTS} />
      </svg>
      <b>{place}</b>
      <span>{points > 0 && `${num(points)} XP`}</span>
    </span>
  )
  if (!p)
    return (
      <li className={`tower at-${place} empty`}>
        <span>
          <span className="person-face" aria-hidden>
            {asking ? <Skel w="var(--face)" h="var(--face)" /> : <span className="user-avatar">?</span>}
          </span>
          <strong>{asking ? <Skel w="84px" h="14px" /> : 'Nobody yet'}</strong>
          <small>{asking && <Skel w="48px" h="11px" />}</small>
          {wall}
        </span>
      </li>
    )
  return (
    <li className={`tower at-${place}`}>
      <Link to={profilePath(p.username)}>
        <PersonFace name={p.username} url={p.avatarUrl} here={here} />
        <strong>{p.username}</strong>
        <small>
          Level {levelAt(p.xp.total).level}
          {own && ' · You'}
        </small>
        {wall}
      </Link>
    </li>
  )
}

/** The ranking: the first three, then everyone else, those with nothing earned yet last and without a place. */
export function Ranking({ list, span }: { list: List; span: XpSpan }) {
  const { status, username } = useAccount()
  const { friends: all, loaded } = useFriends()
  const { friends: here } = useFriendsHere()
  if (list === false) return <p className="home-card friend-none">Couldn’t load the players. Check your connection and open the page again.</p>
  const presence = (name: string) => here.find((f) => same(f.username, name))?.presence
  const order = ranked(list ?? [], span)
  const top = order.slice(0, 3).filter((r) => r.place)
  const rest = order.slice(top.length)
  return (
    <div className="ranking" aria-busy={!list}>
      <ol className="home-card towers" aria-label="First three">
        {([1, 2, 3] as const).map((place) => {
          const p = top[place - 1]?.player
          return <Tower key={place} place={place} player={p} points={p ? p.xp[span] : 0} here={Boolean(p && presence(p.username)?.here)} own={Boolean(p && same(username, p.username))} asking={!list} />
        })}
      </ol>
      {(!list || rest.length > 0) && (
        <ul className="home-card player-rows" aria-label="Everyone else">
          {list
            ? rest.map(({ player: p, place }) => (
                <PlayerRow
                  key={p.username}
                  player={p}
                  place={place}
                  points={p.xp[span]}
                  friend={all.find((f) => same(f.username, p.username))}
                  presence={presence(p.username)}
                  own={same(username, p.username)}
                  waiting={status === 'loading' || (status === 'signed-in' && !loaded)}
                />
              ))
            : Array.from({ length: 6 }, (_, i) => (
                <li key={i} className="player-row">
                  <span className="player-place" />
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
      )}
    </div>
  )
}

/** Your level, how far to the next, and your place in the ranking shown. */
export function YourXp({ list, span }: { list: List; span: XpSpan }) {
  const { status, username } = useAccount()
  if (!ACCOUNTS_ENABLED || list === false) return null
  if (status === 'guest')
    return (
      <section className="home-card your-xp" aria-labelledby="your-xp">
        <h2 id="your-xp">Your XP</h2>
        <p>Reviews, puzzles and games all earn XP. Sign up and yours starts counting.</p>
        <button className="btn accent-btn" onClick={() => openAccountPage('signup')}>
          Sign up
        </button>
      </section>
    )
  const order = ranked(list ?? [], span)
  const at = order.findIndex((r) => same(username, r.player.username))
  // Signed in with no username yet: there's no line for you.
  if (list && at < 0) return null
  const me = order[at]
  const { level, into, need } = levelAt(me?.player.xp.total ?? 0)
  const ahead = me ? order[at - 1]?.player : undefined
  const when = span === 'week' ? 'this week' : 'this month'
  return (
    <section className="home-card your-xp" aria-labelledby="your-xp" aria-busy={!list}>
      <h2 id="your-xp">Your XP</h2>
      <div className="rp-xp">
        <div className="rp-xp-main">
          <div className="rp-xp-head">{me ? `${need - into} XP to level ${level + 1}` : <Skel w="130px" h="15px" />}</div>
          <div className="rp-bar" role="progressbar" aria-label={`Level ${level}: XP`} aria-valuemin={0} aria-valuemax={need} aria-valuenow={into}>
            {me && <span style={{ width: `${(into / need) * 100}%` }} />}
          </div>
          <div className="rp-xp-nums">
            <span className="rp-xp-now">{me ? into : ' '}</span>
            <span>{me && need}</span>
          </div>
        </div>
        <span className="rp-flag" title={me && `Level ${level}`} aria-label={me && `Level ${level}`}>
          {me && level}
        </span>
      </div>
      <p className="your-place">
        {!me ? (
          <Skel w="150px" h="14px" />
        ) : me.place ? (
          <>
            <b>#{me.place}</b> {when}
            {ahead && <span>{`${num(ahead.xp[span] - me.player.xp[span])} XP behind ${ahead.username}`}</span>}
          </>
        ) : (
          `Nothing earned ${when} yet`
        )}
      </p>
      {me?.player.hidden && <small>Only you can see your place until your profile is public.</small>}
    </section>
  )
}

export const EarnXp = () => (
  <section className="home-card earn-xp" aria-labelledby="earn-xp">
    <h2 id="earn-xp">How to earn XP</h2>
    <ul>
      {XP_FOR.map(([what, xp]) => (
        <li key={what}>
          {what} <b>+{xp}</b>
        </li>
      ))}
      <li className="most">
        Most in a day <b>{XP_A_DAY}</b>
      </li>
    </ul>
  </section>
)
