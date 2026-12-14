// The profile's cards: a tile per rating, a rating's line, how you play, your openings, and the days you played.
import { useEffect, useMemo, useState } from 'react'
import { Link } from '../../components/Link'
import { Face } from '../../components/DefaultFace'
import { PillTabs } from '../../components/PillTabs'
import { Flame } from '../../components/PuzzleIcons'
import { RatingLine } from '../../components/RatingLine'
import { Skel } from '../../components/Skeleton'
import { SPEED_ICON } from '../../components/SpeedIcon'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { useAccount } from '../../lib/account'
import type { Color } from '../../lib/evaluation'
import { activeText, unseenCount, useFriends } from '../../lib/friends'
import { byOpening } from '../../lib/gameRecord'
import type { MyGame } from '../../lib/myGames'
import { PUZZLE_PIECE } from '../../lib/nav'
import { profilePath } from '../../lib/publicProfile'
import { gamePhases, PHASES, phaseAccuracy, weakestPhase, type Phase } from '../../lib/phases'
import { activity, DAY_MS, ratingChange, type Perf, type RatingPoint } from '../../lib/profile'
import type { CachedReview } from '../../lib/reviewCache'
import { decodeSaved, type SharedGame } from '../../lib/share'
import type { Speed } from '../../lib/speed'

/** Reviewed games your accuracy by phase is read from. */
export const PHASE_GAMES = 20
/** Friends on the profile: the ones around most lately. */
const FRIENDS = 3

export const pct = (n: number, of: number) => `${Math.round((n / Math.max(1, of)) * 100)}%`
const SHORT_DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })
export const day = (ms: number) => SHORT_DATE.format(ms)

export interface Tile {
  /** The rating it opens; null for a speed you haven't played. */
  id: string | null
  label: string
  /** A speed's icon, or the puzzle piece. */
  icon: Speed | 'puzzles'
  rating: number | null
  /** It's your rating on Chess.com, not one you have here. */
  chesscom?: boolean
}

/** A rating's speed: "blitz" in "lichess:blitz". */
const speedIn = (id: string) => id.split(':')[1]

/**
 * The three speeds most people play, then puzzles. A speed you have no rating in gives its place to another you do have
 * one in (Classical, Daily).
 */
export function tilesFor(perfs: Perf[], puzzles: number | null): Tile[] {
  const rated = perfs.filter((p) => p.rating != null)
  const usual = ['rapid', 'blitz', 'bullet']
  const others = rated.filter((p, i) => !usual.includes(speedIn(p.id)) && rated.findIndex((q) => speedIn(q.id) === speedIn(p.id)) === i)
  const speeds = usual.map((speed): Tile => {
    const perf = rated.find((p) => speedIn(p.id) === speed) ?? others.shift()
    if (!perf) return { id: null, label: speed[0].toUpperCase() + speed.slice(1), icon: speed as Speed, rating: null }
    const name = speedIn(perf.id)
    return { id: perf.id, label: perf.label, icon: name === 'ultrabullet' ? 'bullet' : (name as Speed), rating: perf.rating, chesscom: perf.source === 'chesscom' }
  })
  return [...speeds, { id: puzzles == null ? null : 'puzzles', label: 'Puzzles', icon: 'puzzles', rating: puzzles == null ? null : Math.round(puzzles) }]
}

/** Each tile's icon cropped to its drawing, and how wide that is: the thin ones are drawn larger, so they all look one size. */
export const TILE_ICON: Record<Tile['icon'], [d: string, crop: string, width: number]> = {
  bullet: [SPEED_ICON.bullet, '1.5 7.5 21 9', 33],
  blitz: [SPEED_ICON.blitz, '4.8 1.8 14.4 20.4', 19.5],
  rapid: [SPEED_ICON.rapid, '1 3.45 20 18.05', 26],
  classical: [SPEED_ICON.classical, '.6 7.5 22.7 13', 30],
  daily: [SPEED_ICON.daily, '1.8 2.8 20.4 18.4', 26],
  untimed: [SPEED_ICON.untimed, '3.2 8.2 17.6 7.6', 30],
  puzzles: [PUZZLE_PIECE, '8 16 216 208', 22.5],
}

/** Your ratings, a card each: one grows into its stats (index.css, :root[data-rate]). `picked`: the one last opened. */
export function RatingTiles({ tiles, picked, pending, onPick }: { tiles: Tile[]; picked: string; pending: boolean; onPick: (id: string) => void }) {
  return (
    <div className="pf-tiles" role="group" aria-label="Ratings">
      {tiles.map((t) => {
        const waiting = pending && t.rating == null
        const [d, crop, width] = TILE_ICON[t.icon]
        const inside = (
          <>
            <svg viewBox={crop} width={width} aria-hidden>
              <path d={d} />
            </svg>
            <b className={t.rating == null ? 'none' : ''}>{waiting ? <Skel w="52px" h="18px" /> : (t.rating ?? '–')}</b>
            <small>
              {t.label}
              {t.chesscom && <span> · Chess.com</span>}
            </small>
          </>
        )
        return t.id ? (
          <button key={t.label} className={`home-card pf-tile ${t.id === picked ? 'picked' : ''}`} onClick={() => onPick(t.id!)}>
            {inside}
          </button>
        ) : (
          <div key={t.label} className={`home-card pf-tile ${waiting ? 'skel-group' : ''}`}>
            {inside}
          </div>
        )
      })}
    </div>
  )
}

/** Closes a rating's stats: the card shrinks back. */
export function CloseStats({ onClose }: { onClose: () => void }) {
  return (
    <button className="icon-btn pf-close" onClick={onClose} aria-label="Close" title="Close">
      <svg viewBox="0 0 24 24" aria-hidden>
        <path d="M6 6l12 12M18 6 6 18" />
      </svg>
    </button>
  )
}

type Range = '30' | '90' | 'all'

/** A rating opened: where it is now, how far it moved over the time picked, and its line. */
export function RatingCard({ label, rating, points, highest = 0, theirs, waiting, onClose }: { label: string; rating: number; points: RatingPoint[]; /** Your highest, when it's known from more than these points. */ highest?: number; theirs?: boolean; /** Its line is on the way. */ waiting?: boolean; onClose: () => void }) {
  const now = Date.now()
  const within = (r: Range) => (r === 'all' ? points : points.filter((p) => p.at >= now - Number(r) * DAY_MS))
  // 90 days, unless you haven't played it enough in them.
  const [picked, setPicked] = useState<Range | null>(null)
  const wanted = picked ?? '90'
  const range = within(wanted).length > 1 ? wanted : 'all'
  // The same list each time, so the line only moves when it has somewhere to go.
  const shown = useMemo(() => within(range), [points, range])
  const change = range === 'all' ? ratingChange(points) : ratingChange(points, now - Number(range) * DAY_MS)
  const puzzles = label === 'Puzzle'
  return (
    <section className="home-card pf-rating pf-open" aria-labelledby="rating-head">
      <header className="pf-head">
        <h2 id="rating-head">{label} rating</h2>
        {points.length > 1 && (
          <PillTabs<Range>
            label="Over"
            value={range}
            options={[
              ['30', '30 days', within('30').length < 2],
              ['90', '90 days', within('90').length < 2],
              ['all', 'All'],
            ]}
            onChange={setPicked}
          />
        )}
        <CloseStats onClose={onClose} />
      </header>
      <p className="pf-now">
        <b>{rating}</b>
        {change ? (
          <i className={change > 0 ? 'up' : 'down'}>
            <svg viewBox="0 0 10 9" aria-hidden>
              <path d={change > 0 ? 'M5 0 10 9H0Z' : 'M5 9 0 0H10Z'} />
            </svg>
            {Math.abs(change)}
          </i>
        ) : null}
        {points.length > 1 && (
          <small>
            {range === 'all' ? `since ${day(points[0].at)}` : `in ${range} days`} · best {Math.max(rating, highest, ...points.map((p) => p.rating))}
          </small>
        )}
      </p>
      {shown.length > 1 ? (
        <RatingLine points={shown} />
      ) : (
        <div className="pf-graph-room">
          {waiting ? (
            <Skel w="100%" h="100%" />
          ) : theirs ? (
            <p>Not enough rated {puzzles ? 'puzzles' : 'games'} yet for a line.</p>
          ) : puzzles ? (
            <Link to="/puzzles/rated" className="btn primary">
              Solve puzzles
            </Link>
          ) : (
            <p>Your line starts after a few more rated games.</p>
          )}
        </div>
      )}
    </section>
  )
}

interface PhasesRead {
  accuracy: Record<Phase, number | null>
  weakest: Phase | null
}

// Accuracy by phase means replaying the reviewed games; kept per set of reviews, so the page opens with it next time.
const phasesRead = new Map<string, PhasesRead>()

export interface Reviewed {
  game: MyGame
  review: CachedReview
}

/** Those of your games that are reviewed, newest first. */
export const reviewedOf = (games: MyGame[], reviews: Record<string, CachedReview>): Reviewed[] => games.flatMap((game) => (reviews[game.key] ? [{ game, review: reviews[game.key] }] : []))

/** Your average accuracy over reviewed games, or null with none. */
export function averageAccuracy(reviewed: Reviewed[]): number | null {
  const all = reviewed.flatMap((p) => p.review.accuracy[p.game.color] ?? [])
  return all.length ? all.reduce((s, a) => s + a, 0) / all.length : null
}

/** Your accuracy by phase over these reviewed games, read one game at a time; undefined while it's read. */
export function usePhases(points: Reviewed[], active = true): PhasesRead | undefined {
  const key = points.map((p) => `${p.game.key}:${p.review.at}`).join()
  const [read, setRead] = useState<{ key: string; value: PhasesRead }>()
  useEffect(() => {
    if (!active || phasesRead.has(key)) return
    let live = true
    void (async () => {
      const games: { game: SharedGame; color: Color }[] = []
      for (const p of points) {
        const game = await decodeSaved(p.review.token)
        if (!live) return
        if (!game) continue
        gamePhases(game, p.game.color)
        games.push({ game, color: p.game.color })
        await new Promise((next) => setTimeout(next))
        if (!live) return
      }
      const value = { accuracy: phaseAccuracy(games), weakest: weakestPhase(games)?.phase ?? null }
      phasesRead.set(key, value)
      setRead({ key, value })
    })()
    return () => {
      live = false
    }
  }, [key, active])
  return phasesRead.get(key) ?? (read?.key === key ? read.value : undefined)
}

export const PHASE_LABEL: Record<Phase, string> = { opening: 'Opening', middlegame: 'Middlegame', endgame: 'Endgame' }

/** Your accuracy over your latest reviews, and in each phase of the game. */
export function HowYouPlay({ games, reviews, active }: { games: MyGame[]; reviews: Record<string, CachedReview>; active: boolean }) {
  const latest = useMemo(() => reviewedOf(games, reviews).slice(0, PHASE_GAMES), [games, reviews])
  const phases = usePhases(latest, active)
  const accuracy = averageAccuracy(latest)
  return (
    <section className="home-card" aria-labelledby="play-head">
      <header className="pf-head">
        <h2 id="play-head">How you play</h2>
        <small>{latest.length === 0 ? 'no reviews yet' : latest.length === 1 ? 'last review' : `last ${latest.length} reviews`}</small>
      </header>
      <p className="pf-now">
        <b>{accuracy != null ? accuracy.toFixed(1) : '–'}</b>
        <small>average accuracy</small>
      </p>
      <ul className="pf-rows">
        {PHASES.map((p) => (
          <li key={p}>
            <span>{PHASE_LABEL[p]}</span>
            {phases?.weakest === p && <small>weakest</small>}
            <b>{phases === undefined ? <Skel w="38px" h="15px" /> : (phases.accuracy[p]?.toFixed(1) ?? '–')}</b>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Games in an opening before its win rate is coloured good or bad. */
const ENOUGH = 3

/** The openings you play most, and how often you win with them. */
export function YourOpenings({ games }: { games: MyGame[] }) {
  const openings = useMemo(() => byOpening(games, 4), [games])
  if (!openings.length) return null
  return (
    <section className="home-card" aria-labelledby="openings-head">
      <h2 id="openings-head">Your openings</h2>
      <table className="profile-openings pf-openings">
        <thead>
          <tr>
            <th aria-label="Opening" />
            <th>Games</th>
            <th>Win rate</th>
          </tr>
        </thead>
        <tbody>
          {openings.map((o) => {
            const rate = o.won / o.games
            return (
              <tr key={o.key}>
                <td title={o.label}>
                  <span className="pf-opening">
                    <span>{o.label}</span>
                    <small>as {o.color === 'white' ? 'White' : 'Black'}</small>
                  </span>
                </td>
                <td>{o.games}</td>
                <td className={o.games < ENOUGH ? '' : rate >= 0.55 ? 'up' : rate <= 0.35 ? 'down' : ''}>{pct(o.won, o.games)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </section>
  )
}

/** A few of your friends, the ones around most lately, and the way to all of them. */
export function FriendsCard() {
  const { status } = useAccount()
  const state = useFriends()
  if (status !== 'signed-in') return null
  const mine = state.friends.filter((f) => f.status === 'accepted').sort((a, b) => (b.activeAt ?? 0) - (a.activeAt ?? 0))
  const unseen = unseenCount(state)
  return (
    <section className="home-card" aria-labelledby="friends-head">
      <header className="pf-head">
        <h2 id="friends-head">
          Friends
          {unseen > 0 && (
            <span className="pf-unseen" aria-label={`${unseen} new`}>
              {unseen}
            </span>
          )}
        </h2>
        <Link to="/profile/friends" className="link-btn see-all">
          {mine.length ? `All ${mine.length}` : state.loaded ? 'Add a friend' : 'All'} ›
        </Link>
      </header>
      {state.loaded && !mine.length ? (
        <p className="pf-days-line">No friends yet</p>
      ) : (
        <ul className="pf-friends" aria-busy={!state.loaded}>
          {state.loaded
            ? mine.slice(0, FRIENDS).map((f) => {
                const active = activeText(f.activeAt)
                return (
                  <li key={f.id}>
                    <Link to={profilePath(f.username)}>
                      <span className="user-avatar" aria-hidden>
                        <Face url={f.avatarUrl} name={f.username} />
                      </span>
                      <span>
                        <strong>{f.username}</strong>
                        <small className={active === 'Active now' ? 'friend-online' : ''}>{active}</small>
                      </span>
                    </Link>
                  </li>
                )
              })
            : Array.from({ length: FRIENDS }, (_, i) => (
                <li key={i}>
                  <Skel w="38px" h="38px" />
                  <Skel w="90px" h="14px" />
                </li>
              ))}
        </ul>
      )}
    </section>
  )
}

const MONTH = new Intl.DateTimeFormat('en-GB', { month: 'short' })

/** The days you played a game or solved puzzles on, and your streak: a year of them across a wide screen, fewer on a small one (or `weeks`). */
export function ActivityCard({ times, streak, weeks: wanted }: { times: number[]; streak: number; weeks?: number }) {
  const phone = useMediaQuery('(max-width: 720px)')
  const narrow = useMediaQuery('(max-width: 1140px)')
  const count = wanted ?? (phone ? 12 : narrow ? 26 : 52)
  const today = new Date().toDateString()
  const { weeks, days } = useMemo(() => activity(times, count), [times, count, today])
  // Each month's name over the first week that begins in it; one too close to the next (or the edge) is left out.
  const months = useMemo(() => {
    const monday = new Date()
    monday.setHours(12, 0, 0, 0)
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7) - (count - 1) * 7)
    const names = Array.from({ length: count }, (_, w) => MONTH.format(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + w * 7)))
    const starts = names.flatMap((name, w) => (w === 0 || name !== names[w - 1] ? [{ name, w }] : []))
    return starts.filter(({ w }, i) => (starts[i + 1]?.w ?? count + 1) - w > (count > 26 ? 2 : 1))
  }, [count, today])
  const columns = { gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }
  return (
    <section className="home-card" aria-labelledby="activity-head">
      <header className="pf-head">
        <h2 id="activity-head">Activity</h2>
        {streak > 0 && (
          <span className="pf-streak" title="Days in a row on Rookahead">
            <Flame size={20} />
            {streak}-day streak
          </span>
        )}
      </header>
      <div className="pf-months" style={columns} aria-hidden>
        {months.map(({ name, w }) => (
          <span key={w} style={{ gridColumnStart: w + 1 }}>
            {name}
          </span>
        ))}
      </div>
      <div className="pf-days" style={columns} aria-hidden>
        {weeks.flatMap((week, w) => week.map((step, d) => <i key={`${w}-${d}`} className={step == null ? 'ahead' : `s${step}`} />))}
      </div>
      <p className="pf-days-line">
        {days} {days === 1 ? 'day' : 'days'} played in the last {count === 52 ? 'year' : `${count} weeks`}
      </p>
    </section>
  )
}
