import type { ReactNode } from 'react'
import type { CoachSession } from '../lib/games'
import { howItEnded, type GameDay } from '../lib/homeGames'
import { dayLabel, type MyGame } from '../lib/myGames'
import type { CachedReview } from '../lib/reviewCache'
import { gameMedals, MEDALS } from '../lib/medals'
import { navigate } from '../lib/router'
import { speedOf } from '../lib/speed'
import { MedalIcon } from './MedalIcon'
import { ResultMark } from './ResultMark'
import { Skel } from './Skeleton'
import { SpeedIcon } from './SpeedIcon'

/** Games on Home, and on the profile. */
export const HOME_GAMES = 3

/** The hour a game ended, for rows already under their day's heading. */
const TIME = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })
const WORD: Record<MyGame['result'], string> = { win: 'Won', loss: 'Lost', draw: 'Drew' }

interface Props {
  games: MyGame[]
  reviews: Record<string, CachedReview>
  onOpen: (game: MyGame, review?: CachedReview) => void
  /** Your games couldn't be fetched just now (the ones from before still show). */
  error?: string
  /** The profile's list: its own title, and how many games there are in all. */
  recent?: number
  /** Someone else's games, and where all of them are. */
  theirs?: string
}

/** "6 games · 4 won, 1 lost, 1 drawn · 3 min: 3127 → 3165" */
function daySummary(day: GameDay): string {
  const results = [day.won && `${day.won} won`, day.lost && `${day.lost} lost`, day.drawn && `${day.drawn} drawn`].filter(Boolean).join(', ')
  const count = day.won + day.lost + day.drawn
  if (day.games[0]?.coach) return `${count} ${count === 1 ? 'session' : 'sessions'}`
  const parts = [`${count} ${count === 1 ? 'game' : 'games'}`, results]
  if (day.rating) parts.push(`${day.rating.time}: ${day.rating.from} → ${day.rating.to}`)
  return parts.join(' · ')
}

/**
 * Home's My games: your latest games as a plain list, each with when it was played, your accuracy once reviewed
 * and a badge for a Legendary move.
 */
export function HomeGames({ games, reviews, onOpen, error, recent, theirs }: Props) {
  const shown = games.slice(0, recent ?? HOME_GAMES)
  return (
    <>
      <header className="home-card-head">
        <h2 id="my-games">{recent ? 'Recent games' : 'My games'}</h2>
        <button className="link-btn see-all" onClick={() => navigate(theirs ?? '/profile/games')}>
          {recent && !theirs ? `All ${games.length}` : 'All games'} ›
        </button>
      </header>
      {error && <p className="games-error">{error}</p>}
      <ul className="home-games">
        {shown.map((g) => (
          <li key={`${g.source}:${g.id ?? g.key}`}>
            <GameRow game={g} review={reviews[g.key]} onOpen={onOpen} theirs={Boolean(theirs)} />
          </li>
        ))}
      </ul>
    </>
  )
}

/** Games under a heading per day (how the day went, and your rating through it), each row with the hour it ended. */
export function GameDays({ days, reviews, onOpen, theirs, menu, fresh }: { days: GameDay[]; reviews: Record<string, CachedReview>; onOpen: Props['onOpen']; theirs?: boolean; /** What a row offers besides opening it. */ menu?: (game: MyGame) => ReactNode; /** One just added: it lights up. */ fresh?: string | null }) {
  return days.map((day) => (
    <section key={day.label} className="home-day" aria-label={day.label}>
      <h3 className="home-day-head">
        <b>{day.label}</b>
        <span>{daySummary(day)}</span>
      </h3>
      <ul className="home-games">
        {day.games.map((g) => (
          <li key={`${g.source}:${g.id ?? g.key}`} className={g.id && g.id === fresh ? 'fresh' : undefined}>
            <GameRow game={g} review={reviews[g.key]} onOpen={onOpen} when="time" theirs={theirs} />
            {menu?.(g)}
          </li>
        ))}
      </ul>
    </section>
  ))
}

function GameRow({ game, review, onOpen, when = 'day', theirs }: { game: MyGame; review?: CachedReview; onOpen: Props['onOpen']; when?: 'day' | 'time'; theirs?: boolean }) {
  const opponent = game.color === 'white' ? game.black : game.white
  const mine = review?.accuracy[game.color]
  const legendary = review?.brilliant[game.color] ?? 0
  const medals = gameMedals(game, review)
  const ended = howItEnded(game)
  // Of one you added only the day is known: its clock says more than a made-up hour.
  const at = when === 'day' ? dayLabel(game.endedAt) : game.source === 'added' ? game.time : TIME.format(game.endedAt)
  if (game.coach) return <SessionRow game={game} session={game.coach} review={review} onOpen={onOpen} at={at} />
  return (
    <button
      className="home-game"
      onClick={() => onOpen(game, review)}
      title={[ended, game.opening].filter(Boolean).join(' · ') || undefined}
      aria-label={`${WORD[game.result]} against ${opponent.name}, ${game.time}${at === game.time ? '' : `, ${at}`}${ended ? `, ${ended}` : ''}. ${legendary ? `${legendary} Legendary ${legendary === 1 ? 'move' : 'moves'}. ` : ''}${medals.length ? `${medals.filter((m) => m !== 'legendary').map((m) => MEDALS[m].label).join(', ')}. ` : ''}${theirs ? `${review && mine != null ? `${mine.toFixed(1)} accuracy. ` : ''}Open the game` : review ? `Your accuracy ${mine != null ? mine.toFixed(1) : 'unknown'}: open the review` : 'Review it'}`}
    >
      {/* How it went, in the result's colour. */}
      <ResultMark result={game.result} />
      <span className="home-game-text">
        <span className="home-game-title">
          <strong>{opponent.name}</strong>
          {opponent.rating != null && <span className="home-game-rating">({opponent.rating})</span>}
        </span>
        <span className="home-game-detail">
          {/* How fast, as an icon (its name and the clock in its tooltip), then when. */}
          <SpeedIcon speed={speedOf(game.time, game.source)} time={game.time} />
          {at}
          <Went review={review} mine={mine} medals={medals} theirs={theirs} />
        </span>
      </span>
    </button>
  )
}

/** How a game went, at the end of its row's second line. */
function Went({ review, mine, medals, theirs }: { review?: CachedReview; mine?: number | null; medals: ReturnType<typeof gameMedals>; theirs?: boolean }) {
  return (
    <>
      {/* Not reviewed yet: said in words, in Game review's lilac; the whole row is the way to review it. */}
      {!review && !theirs && (
        <>
          <span aria-hidden>·</span>
          <span className="game-to-review">To review</span>
        </>
      )}
      {/* Your accuracy once it's reviewed. */}
      {review && mine != null && (
        <>
          <span aria-hidden>·</span>
          {mine.toFixed(1)} accuracy
        </>
      )}
      {/* Its medals: the rarest, and how many more. */}
      {medals.length > 0 && (
        <span className="game-medals">
          <span aria-hidden>·</span>
          <MedalIcon medal={medals[0]} size={18} />
          {medals.length > 1 && <span className="game-medals-more">+{medals.length - 1}</span>}
        </span>
      )}
    </>
  )
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1)
const stopsOf = ({ mode, stops }: CoachSession) => (mode === 'hardcore' ? '' : stops ? `${stops} ${stops === 1 ? 'stop' : 'stops'}` : 'No stops')

/** A session with the coach: the side you played, the opening, and how often she stopped you (in Hardcore she never does). */
function SessionRow({ game, session, review, onOpen, at }: { game: MyGame; session: CoachSession; review?: CachedReview; onOpen: Props['onOpen']; at: string }) {
  const mine = review?.accuracy[game.color]
  const name = game.opening ?? 'Game with Cassie'
  const stops = stopsOf(session)
  return (
    <button
      className="home-game session"
      onClick={() => onOpen(game, review)}
      aria-label={`${name}, as ${cap(game.color)}, ${cap(session.mode)}, ${at}${stops ? `, ${stops.toLowerCase()}` : ''}. ${review ? `Your accuracy ${mine != null ? mine.toFixed(1) : 'unknown'}: open the review` : 'Review it'}`}
    >
      <span className={`session-side ${game.color}`} />
      <span className="home-game-text">
        <span className="home-game-title">
          <strong>{name}</strong>
        </span>
        <span className="home-game-detail">
          {cap(session.mode)}
          <span aria-hidden>·</span>
          {at}
          <Went review={review} mine={mine} medals={gameMedals(game, review)} />
        </span>
      </span>
      {stops && <span className={`session-stops ${session.stops ? '' : 'none'}`}>{stops}</span>}
    </button>
  )
}

/** The profile's card of your latest sessions with the coach. */
export function CoachSessions({ sessions, reviews, onOpen, recent }: { sessions: MyGame[]; reviews: Record<string, CachedReview>; onOpen: Props['onOpen']; recent: number }) {
  return (
    <section className="home-card games-card coach-card" aria-labelledby="coach-sessions">
      <header className="home-card-head">
        <h2 id="coach-sessions">Coach sessions</h2>
        <button className="link-btn see-all" onClick={() => navigate('/profile/coach')}>
          All {sessions.length} ›
        </button>
      </header>
      <ul className="home-games">
        {sessions.slice(0, recent).map((g) => (
          <li key={`${g.endedAt}`}>
            <GameRow game={g} review={reviews[g.key]} onOpen={onOpen} />
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Home's games on their way: a day's heading and rows the shape of the real ones. */
export function HomeGamesSkeleton({ recent }: { recent?: number }) {
  return (
    <div className="skel-group" aria-busy aria-label="Loading your games">
      <header className="home-card-head">
        <h2>{recent ? 'Recent games' : 'My games'}</h2>
      </header>
      <GameRowsSkeleton rows={recent ?? HOME_GAMES} />
    </div>
  )
}

/** A day of games on its way: its heading and rows the shape of the real ones. */
export function GameDaysSkeleton({ rows }: { rows: number }) {
  return (
    <div className="home-day">
      <h3 className="home-day-head">
        <Skel w="64px" h="13px" />
      </h3>
      <GameRowsSkeleton rows={rows} />
    </div>
  )
}

/** Rows of games on their way, the shape of the real ones. */
function GameRowsSkeleton({ rows }: { rows: number }) {
  return (
    <ul className="home-games">
      {Array.from({ length: rows }, (_, i) => (
        <li key={i}>
          <span className="home-game">
            <Skel w="22px" h="22px" className="game-res" />
            <span className="home-game-text">
              <Skel w={`${42 - (i % 3) * 6}%`} h="14px" />
              <Skel w={`${30 - (i % 2) * 6}%`} h="12px" />
            </span>
          </span>
        </li>
      ))}
    </ul>
  )
}
