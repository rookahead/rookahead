// Someone else's profile (rookahead.com/@name): who they are, their games on Rookahead and Lichess, their ratings, the
// days they played and their friends. The database sends what's kept here, if it may be seen; Lichess the rest. Nothing
// from Chess.com.
import { useEffect, useMemo, useState } from 'react'
import { client } from './account'
import { readBadges, type Badge } from './badges'
import type { Color } from './evaluation'
import type { PlayedGame } from './games'
import { lichessGameUrl } from './lichess'
import { mainRatings, ratingsOf, withLichess, type LichessRatings } from './lichessRatings'
import { gamesOf, theirPlayed, type MyGame } from './myGames'
import { perfsFor, type Perf } from './profile'
import { parseProgress, type PuzzleProgress } from './puzzleStore'
import type { CachedReview } from './reviewCache'
import type { Speed } from './speed'

export interface Player {
  username: string
  avatarUrl: string | null
  joined: number
  /** Their Lichess username, from the account they connected. */
  lichess: string | null
  /** Anyone can open it; otherwise you're a friend, or it's yours. */
  isPublic: boolean
  played: PlayedGame[]
  /** How each reviewed game went, by the game's key. The reviews themselves aren't sent. */
  reviews: Record<string, CachedReview>
  /** Their results, without the puzzles; null before the first. */
  puzzles: PuzzleProgress | null
  friends: PlayerFriend[]
  badges: Badge[]
}

export interface PlayerFriend {
  username: string
  avatarUrl: string | null
  lichess: string | null
  /** At the speed they play most on Lichess, else in puzzles. */
  rating: { icon: Speed | 'puzzles'; value: number } | null
}

type Json = Record<string, unknown>
const obj = (v: unknown): Json => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : {})
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const sides = <T,>(v: unknown, of: (x: unknown) => T): Record<Color, T> => ({ white: of(obj(v).white), black: of(obj(v).black) })

/** What the database sent, made safe: it's what their app saved, so nothing about it is taken for granted. */
export function readPlayer(raw: unknown): Player | null {
  const p = obj(raw)
  if (typeof p.username !== 'string') return null
  return {
    username: p.username,
    avatarUrl: typeof p.avatar_url === 'string' ? p.avatar_url : null,
    joined: Date.parse(String(p.joined)),
    lichess: typeof p.lichess === 'string' ? p.lichess : null,
    isPublic: p.public === true,
    played: list(p.games).filter((g): g is PlayedGame => {
      const { id, pgn, color, result, level, endedAt, clock } = obj(g)
      return typeof id === 'string' && typeof pgn === 'string' && typeof clock === 'string' && (color === 'white' || color === 'black') && (result === 'win' || result === 'loss' || result === 'draw') && num(level) !== null && num(endedAt) !== null
    }),
    reviews: Object.fromEntries(
      Object.entries(obj(p.reviews)).map(([key, v]) => [
        lichessGameUrl(key),
        { token: '', white: '', black: '', accuracy: sides(obj(v).accuracy, num), brilliant: sides(obj(v).brilliant, (n) => num(n) ?? 0), backToBack: sides(obj(v).backToBack, (b) => b === true), at: num(obj(v).at) ?? 0 },
      ]),
    ),
    puzzles: p.puzzles ? parseProgress(p.puzzles) : null,
    badges: readBadges(p.badges),
    friends: list(p.friends).flatMap((raw) => {
      const { username, avatar_url, lichess, puzzles } = obj(raw)
      if (typeof username !== 'string') return []
      return [{ username, avatarUrl: typeof avatar_url === 'string' ? avatar_url : null, lichess: typeof lichess === 'string' ? lichess : null, rating: num(puzzles) === null ? null : { icon: 'puzzles' as const, value: Math.round(num(puzzles)!) } }]
    }),
  }
}

/** Someone's page; null when there's none by that name you may see, undefined when it couldn't be asked. */
async function fetchPlayer(name: string): Promise<Player | null | undefined> {
  try {
    const c = await client()
    const { data, error } = await c.rpc('player_page', { name })
    return error ? undefined : readPlayer(data)
  } catch {
    return undefined
  }
}

/** The last one opened, so going to their games or to one of them and back doesn't ask for it all again. */
let last: { name: string; at: number; player: Player; online?: MyGame[]; known?: LichessRatings | null } | null = null
const KEEP_MS = 5 * 60_000
const kept = (name: string) => (last?.name === name.toLowerCase() && Date.now() - last.at < KEEP_MS ? last : null)

export interface PlayerPage {
  /** undefined: asking; null: none you may see; false: couldn't ask. */
  player: Player | null | undefined | false
  /** Played on Rookahead and on Lichess, newest first. */
  games: MyGame[]
  perfs: Perf[]
  /** Lichess's part is still on its way. */
  waiting: boolean
  /** When they played a game. */
  gameTimes: number[]
}

export function usePlayerPage(name: string): PlayerPage {
  const [player, setPlayer] = useState<PlayerPage['player']>(() => kept(name)?.player)
  const [online, setOnline] = useState<MyGame[] | undefined>(() => kept(name)?.online)
  const [known, setKnown] = useState<LichessRatings | null | undefined>(() => kept(name)?.known)
  useEffect(() => {
    let live = true
    const had = kept(name)
    setPlayer(had?.player)
    setOnline(had?.online)
    setKnown(had?.known)
    if (had?.online && had.known !== undefined) return
    void (async () => {
      const p = had?.player ?? (await fetchPlayer(name))
      if (!live) return
      setPlayer(p === undefined ? false : p)
      if (!p) return
      const entry: NonNullable<typeof last> = (last = { name: name.toLowerCase(), at: Date.now(), player: p })
      const user = p.lichess
      await Promise.all([
        (user ? ratingsOf(user) : Promise.resolve(null)).catch(() => null).then((r) => {
          entry.known = r
          if (live) setKnown(r)
        }),
        (user ? gamesOf('lichess', user) : Promise.resolve([])).then(
          (list) => {
            entry.online = list
            if (live) setOnline(list)
          },
          // Lichess is busy, or can't be reached: what's kept here still shows, and they're asked for next time.
          () => live && setOnline([]),
        ),
      ])
    })()
    return () => {
      live = false
    }
  }, [name])

  const games = useMemo(() => {
    if (!player) return []
    return [...player.played.map((g) => theirPlayed(g, player.username)), ...(online ?? [])].sort((a, b) => b.endedAt - a.endedAt)
  }, [player, online])
  const perfs = useMemo(() => withLichess(perfsFor(games, 'lichess'), known ?? null), [games, known])
  const gameTimes = useMemo(() => {
    // Lichess says which days they played before the games it sent begin.
    const oldest = Math.min(...games.filter((g) => g.source === 'lichess').map((g) => g.endedAt))
    return [...games.map((g) => g.endedAt), ...perfs.flatMap((p) => p.points.filter((point) => point.at < oldest).map((point) => point.at))]
  }, [games, perfs])
  return { player, games, perfs, waiting: online === undefined || known === undefined, gameTimes }
}

/** How many friends the page shows in its row. */
export const FRIENDS_SHOWN = 12

/** The first of their friends, with their ratings. */
export function useFriendRatings(player: Player | null | undefined | false): PlayerFriend[] {
  return useRatings(useMemo(() => (player ? player.friends.slice(0, FRIENDS_SHOWN) : []), [player]))
}

/** Each with the rating they play for online once Lichess has said (one question for all of them); their puzzle rating until then. */
export function useRatings<T extends Pick<PlayerFriend, 'lichess' | 'rating'>>(first: T[]): T[] {
  const [online, setOnline] = useState<Awaited<ReturnType<typeof mainRatings>>>({})
  const names = first.flatMap((f) => f.lichess ?? []).join(',')
  useEffect(() => {
    if (!names) return
    let live = true
    // Offline or busy: their puzzle ratings stay.
    mainRatings(names.split(',')).then(
      (r) => live && setOnline(r),
      () => {},
    )
    return () => {
      live = false
    }
  }, [names])
  return first.map((f) => {
    const r = f.lichess ? online[f.lichess.toLowerCase()] : undefined
    return r ? { ...f, rating: { icon: r.speed === 'ultrabullet' ? 'bullet' : r.speed, value: r.rating } } : f
  })
}
