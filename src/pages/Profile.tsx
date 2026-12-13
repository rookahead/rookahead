import { useEffect, useMemo, useState } from 'react'
import { GameDays, GameDaysSkeleton, HomeGames, HomeGamesSkeleton } from '../components/HomeGames'
import { PillTabs } from '../components/PillTabs'
import { puzzlePoints, PuzzleStats, puzzleStatTabs, puzzleTimes } from '../components/PuzzleStats'
import { Link } from '../components/Link'
import { OpenGameDialog } from '../components/LoadGameDialog'
import { NavIcon, PencilIcon } from '../components/NavIcons'
import { PageHeader } from '../components/PageHeader'
import { ShareProfileButton } from '../components/ShareProfile'
import { Skel } from '../components/Skeleton'
import { StatTabs } from '../components/StatTabs'
import { AvatarFace, Gear } from '../components/UserCard'
import { UsernameForm } from '../components/UsernameForm'
import { WindowDialog } from '../components/WindowDialog'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { useLegendaryMoves } from '../hooks/useLegendaryMoves'
import { openMyGame, useMyGames } from '../hooks/useMyGames'
import { useSettled } from '../hooks/useSettled'
import { ACCOUNTS_ENABLED, openAccountPage, useAccount } from '../lib/account'
import type { Color } from '../lib/evaluation'
import { byOpening } from '../lib/gameRecord'
import { gameDays } from '../lib/homeGames'
import { SOURCE_LABEL, SPEED_GAMES, speedGames, speedGamesNow, type GameSource, type MyGame } from '../lib/myGames'
import { useLichessRatings, useLichessTotals, withLichess } from '../lib/lichessRatings'
import { LOAD_GAME_EVENT } from '../lib/nav'
import { PHASES } from '../lib/phases'
import { perfsFor, perfStats, withTotals, type Perf, type PerfTotals, type Results } from '../lib/profile'
import { keepPublicStats, updatePublicStats, usePublicProfile, type PublicStats } from '../lib/publicProfile'
import { localDayNumber } from '../lib/puzzles'
import { loadProgress, visitStreak } from '../lib/puzzleStore'
import type { CachedReview } from '../lib/reviewCache'
import { goBack, navigate, usePathname } from '../lib/router'
import type { Settings } from '../lib/settings'
import { useStoreVersion } from '../lib/syncBus'
import { ActivityCard, averageAccuracy, CloseStats, day, FriendsCard, HowYouPlay, pct, PHASE_GAMES, PHASE_LABEL, RatingCard, RatingTiles, reviewedOf, tilesFor, usePhases, YourOpenings, type Reviewed } from './profile/Dashboard'
import { FriendsPanel } from './profile/FriendsPanel'
import { ProfileRows } from './settings/Profile'

const PAGE = 40
/** A phone shows a few at a time, so it has a much shorter list to draw before the page can open. */
const PHONE_PAGE = 15
/** How long a rating's stats wait for its games before showing the ones there are. */
const STATS_WAIT_MS = 3500

/** The profile itself, and the pages it opens: every game, a rating's stats, your friends. */
type View = 'overview' | 'games' | 'stats' | 'friends'
type Show = 'all' | 'unreviewed' | MyGame['result']
type SourceFilter = 'all' | GameSource

const PUZZLES = 'puzzles'

/** /profile, /profile/games (or the old /games), /profile/stats, /profile/friends. */
const viewFor = (path: string): View => (/\/stats\/?$/.test(path) ? 'stats' : /\/friends\/?$/.test(path) ? 'friends' : /games\/?$/.test(path) ? 'games' : 'overview')
const VIEW_TITLE: Record<View, string> = { overview: 'Profile', games: 'Games', stats: 'Stats', friends: 'Friends' }

// The rating whose stats you opened, so a refresh there shows it again.
const PICKED_KEY = 'rookahead.profile.rating'

const matches = (g: MyGame, s: Show, reviews: Record<string, CachedReview>) => (s === 'all' ? true : s === 'unreviewed' ? !reviews[g.key] : g.result === s)

interface Props {
  /** It stays mounted: whether it's the page on screen. */
  active: boolean
  settings: Settings
  updateSettings: (patch: Partial<Settings>) => void
  onOpenAnalysis: () => void
  onOpenSettings: () => void
}

/**
 * Your profile: who you are, a card per rating (online play goes through Lichess, so those are your Lichess ratings,
 * and our puzzles), your latest games, your openings, how you play and the days you played. A rating's card grows into
 * its stats, in place of the rest; All games and Friends are pages of their own.
 */
export function ProfilePage({ active, settings, updateSettings, onOpenAnalysis, onOpenSettings }: Props) {
  const users = { chesscom: settings.chesscomUser, lichess: settings.lichessUser }
  const { games, reviews, loading, errors } = useMyGames(users, active)
  const busy = useSettled(loading && !games.length)
  const phone = useMediaQuery('(max-width: 1140px)')
  // One column: what you did lately, and how you play, take turns.
  const small = useMediaQuery('(max-width: 720px)')
  const [front, setFront] = useState<'overview' | 'play'>('overview')
  const [statTab, setStatTab] = useState('highlights')
  const view = viewFor(usePathname())
  const puzzlesVersion = useStoreVersion('puzzles')
  const puzzles = useMemo(() => loadProgress(), [puzzlesVersion])

  const { known, loading: ratingsLoading } = useLichessRatings(users.lichess, active)
  const online = useMemo(() => withLichess(perfsFor(games, 'lichess'), known), [games, known])
  const chesscom = useMemo(() => perfsFor(games, 'chesscom'), [games])
  const computer = useMemo(() => perfsFor(games, 'rookahead'), [games])
  // Your ratings are the ones you play for here: online, through Lichess. Chess.com's (from the games brought in) stand in
  // only for someone with none of those.
  const here = online.some((p) => p.rating != null) ? online : [...online, ...chesscom]
  const [picked, setPickedNow] = useState<string | null>(() => sessionStorage.getItem(PICKED_KEY))
  const setPicked = (id: string) => {
    setPickedNow(id)
    sessionStorage.setItem(PICKED_KEY, id)
  }
  // The rating you play most that has a line to show: online, else Chess.com, else puzzles.
  const rated = here.filter((p) => p.rating != null)
  const main = rated.find((p) => p.points.length > 1) ?? rated[0] ?? null
  // Whose stats are open, or were last: what you picked, while it's still there.
  const all = [...here, ...computer]
  const perf = all.find((p) => p.id === picked) ?? null
  const selected = perf ? perf.id : picked === PUZZLES ? PUZZLES : (main?.id ?? PUZZLES)
  const shown = perf ?? all.find((p) => p.id === selected) ?? null
  const totals = useLichessTotals(users.lichess, view === 'stats' && shown?.source === 'lichess' ? shown.id.split(':')[1] : null)

  const puzzleLine = useMemo(() => puzzlePoints(puzzles), [puzzles])
  const tiles = useMemo(() => tilesFor(here, puzzles.rating), [here, puzzles])
  const times = useMemo(() => {
    // Lichess says which days you played before the games kept here begin.
    const oldest = Math.min(...games.filter((g) => g.source === 'lichess').map((g) => g.endedAt))
    const before = online.flatMap((p) => p.points.filter((point) => point.at < oldest).map((point) => point.at))
    return [...games.map((g) => g.endedAt), ...before, ...puzzleTimes(puzzles)]
  }, [games, online, puzzles])

  const open = async (game: MyGame, review?: CachedReview) => {
    await openMyGame(game, review)
    onOpenAnalysis()
  }
  const [loadOpen, setLoadOpen] = useState(false)
  const loadGame = () => setLoadOpen(true)
  // Phones: Load a game is the tab bar's button on this page (TabBar.tsx).
  useEffect(() => {
    window.addEventListener(LOAD_GAME_EVENT, loadGame)
    return () => window.removeEventListener(LOAD_GAME_EVENT, loadGame)
  }, [])
  // What your public profile shows, kept up to date while it's public (lib/publicProfile.ts).
  const { moves: legendary } = useLegendaryMoves(games, reviews)
  const publicStats = useMemo<PublicStats>(
    () => ({
      online: online.filter((p) => p.rating != null).map((p) => ({ label: p.label, rating: p.rating ?? 0, games: p.total ?? p.games.length })),
      puzzles: { rating: Math.round(puzzles.rating), solved: puzzles.solved },
      games: games.length,
      reviewed: games.filter((g) => reviews[g.key]).length,
      legendary: legendary.length,
    }),
    [online, puzzles, games, reviews, legendary],
  )
  // On the card you share.
  const ratings = tiles.flatMap((t) => (t.rating == null ? [] : [{ label: t.label, rating: t.rating }]))
  const isPublic = usePublicProfile()
  useEffect(() => {
    if (busy || loading) return
    keepPublicStats(publicStats)
    if (isPublic) void updatePublicStats(publicStats)
  }, [isPublic, busy, loading, publicStats])
  const importError = Object.values(errors).find(Boolean)
  const none = games.length === 0 && !loading && !busy

  const pick = (id: string) => {
    setPicked(id)
    navigate('/profile/stats')
  }
  const close = () => goBack('/profile')
  const recent = small ? 2 : 4

  const bringIn = (
    <section className="home-card accent-card hero-card" aria-labelledby="games-hero">
      <h2 id="games-hero">Bring in your games</h2>
      <p>Add your Chess.com or Lichess username and your recent games show up here, ready to review.</p>
      <UsernameForm key={importError ?? ''} error={importError} onSaved={(site, name) => updateSettings(site === 'chesscom' ? { chesscomUser: name } : { lichessUser: name })} />
    </section>
  )

  let stats
  if (view === 'stats') {
    const tabs = [...all.map((p) => [p.id, p.label] as const), [PUZZLES, 'Puzzles'] as const]
    stats = (
      <>
        {tabs.length > 1 && <PillTabs className="pf-stats-tabs" label="Rating" value={selected} options={tabs} onChange={setPicked} />}
        {/* One card for whichever is picked, so its line moves from one rating's to the next's. */}
        {selected === PUZZLES ? (
          <RatingCard label="Puzzle" rating={Math.round(puzzles.rating)} points={puzzleLine} onClose={close} />
        ) : (
          shown?.rating != null && <RatingCard label={shown.label} rating={shown.rating} points={shown.points} highest={totals?.highest?.rating} onClose={close} />
        )}
        {selected === PUZZLES ? (
          phone ? (
            <StatTabs label="Puzzle stats" tabs={puzzleStatTabs(puzzles)} value={statTab} onChange={setStatTab} />
          ) : (
            <PuzzleStats progress={puzzles} hideCard />
          )
        ) : shown ? (
          <PerfStatsView key={shown.id} perf={shown} totals={totals} user={users.lichess} reviews={reviews} onClose={close} phone={phone} tab={statTab} onTab={setStatTab} />
        ) : (
          <StatsSkeleton />
        )}
      </>
    )
  }

  const loadDialog = <OpenGameDialog open={loadOpen} onClose={() => setLoadOpen(false)} settings={settings} updateSettings={updateSettings} onOpenAnalysis={onOpenAnalysis} />

  // Every game and your friends are pages of their own, with a way back here.
  if (view === 'games' || view === 'friends')
    return (
      <div className="home-page">
        <PageHeader phoneOnly back="/profile" phoneTitle={VIEW_TITLE[view]} phoneSub={view === 'games' && games.length ? `${games.length} games` : undefined} />
        <main className={`profile games-page pf-page ${view === 'games' ? 'profile-games-full' : ''}`}>
          {!phone && <BackLink />}
          {view === 'games' ? (
            none ? (
              bringIn
            ) : (
              <GamesCard games={games} reviews={reviews} busy={busy} phone={phone} error={importError} onOpen={(g, r) => void open(g, r)} />
            )
          ) : (
            <FriendsPanel onOpenAnalysis={onOpenAnalysis} />
          )}
        </main>
        {loadDialog}
      </div>
    )

  return (
    <div className="home-page">
      <main className="profile games-page">
        <ProfileCard users={users} phone={phone} ratings={ratings} onLinked={onOpenSettings} />
        {stats ?? (
          <>
            <RatingTiles tiles={tiles} picked={selected} pending={busy || ratingsLoading} onPick={pick} />
            {small && (
              <PillTabs
                label="Show"
                value={front}
                options={[
                  ['overview', 'Overview'],
                  ['play', 'Play style'],
                ]}
                onChange={setFront}
              />
            )}
            <div className="pf-cols">
              {(!small || front === 'overview') && (
                <div className="profile-main">
                  {none ? (
                    bringIn
                  ) : (
                    <section className="home-card games-card" aria-labelledby="my-games">
                      {/* Home's own list. */}
                      {busy ? <HomeGamesSkeleton recent={recent} /> : <HomeGames games={games} reviews={reviews} error={importError} onOpen={(g, r) => void open(g, r)} recent={recent} />}
                    </section>
                  )}
                  <FriendsCard />
                </div>
              )}
              {(!small || front === 'play') && (
                <div className="profile-main">
                  <HowYouPlay games={games} reviews={reviews} active={active && !busy} />
                  <YourOpenings games={games} />
                </div>
              )}
            </div>
            {(!small || front === 'overview') && <ActivityCard times={times} streak={Math.max(1, visitStreak(puzzles, localDayNumber(new Date())))} />}
          </>
        )}
      </main>
      {loadDialog}
    </div>
  )
}

/** The way back to the profile from the pages it opens, on a wide screen (a phone's bar has Back). */
const BackLink = () => (
  <Link to="/profile" className="pf-back">
    <NavIcon name="back" />
    Profile
  </Link>
)

/** You, at the head of the page: your accounts, and the ways to edit, share and set up. Who sees your profile is in Edit profile. */
function ProfileCard({ users, phone, ratings, onLinked }: { users: { chesscom: string; lichess: string }; phone: boolean; ratings: { label: string; rating: number }[]; onLinked: () => void }) {
  const { status, account, username } = useAccount()
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const signedIn = status === 'signed-in' && account
  const name = username ?? (signedIn ? account.name : status === 'loading' ? 'Signing in…' : 'Guest')
  return (
    <section className="pf-card" aria-label="You">
      <div className="profile-who">
        <span className={`user-avatar profile-avatar ${signedIn || status === 'loading' ? '' : 'guest'}`} aria-hidden>
          <AvatarFace account={account} />
        </span>
        <div className="profile-name">
          <h1>{name}</h1>
          {status === 'guest' && <p>Your games and puzzles on this device</p>}
          <p className="pf-sites">
            {(['lichess', 'chesscom'] as const).map((s) =>
              users[s].trim() ? (
                <button key={s} className="link-btn profile-site" onClick={onLinked} title="Change">
                  {SOURCE_LABEL[s]} <b>{users[s]}</b>
                </button>
              ) : (
                <button key={s} className="link-btn profile-site" onClick={onLinked}>
                  Add {SOURCE_LABEL[s]}
                </button>
              ),
            )}
          </p>
        </div>
        {phone && (
          <Link to="/settings" className="btn line-btn round" aria-label="Settings" title="Settings">
            <Gear />
          </Link>
        )}
        {/* Signing in, the same buttons are there, so nothing moves when you are. */}
        <div className="pf-actions">
          {status !== 'guest' ? (
            <button className="btn line-btn" disabled={!signedIn} onClick={() => setEditing(true)}>
              <PencilIcon />
              Edit profile
            </button>
          ) : (
            ACCOUNTS_ENABLED && (
              <>
                <button className="btn primary" onClick={() => openAccountPage('signup')}>
                  Sign up
                </button>
                <button className="btn ghost" onClick={() => openAccountPage('login')}>
                  Log in
                </button>
              </>
            )
          )}
          {(username || status === 'loading') && <ShareProfileButton username={username ?? ''} ratings={ratings} onError={setError} />}
          {!phone && (
            <Link to="/settings" className="btn line-btn">
              <Gear />
              Settings
            </Link>
          )}
        </div>
      </div>
      {error && <p className="form-error">{error}</p>}
      {editing && (
        <WindowDialog title="Edit profile" onClose={() => setEditing(false)}>
          <ProfileRows />
        </WindowDialog>
      )}
    </section>
  )
}

/**
 * One rating's stats: how your games went, highlights, who you played, and what your reviews say. Over every game where
 * Lichess counts them (`totals`); the rest is read from your latest ones, and says so.
 */
function PerfStatsView({
  perf: kept,
  totals,
  user,
  reviews,
  onClose,
  phone,
  tab,
  onTab,
}: {
  perf: Perf
  totals: PerfTotals | null
  user: string
  reviews: Record<string, CachedReview>
  onClose: () => void
  phone: boolean
  /** On a phone, the highlights and the rest are tabs: the one open, kept from rating to rating. */
  tab: string
  onTab: (id: string) => void
}) {
  // Few of its games are kept here, so its latest ones are fetched. The ones from last time show meanwhile; without any,
  // there's a short wait, so the numbers don't change as you read them, and then the few there are.
  const speed = kept.id.split(':')[1]
  const few = kept.source === 'lichess' && kept.games.length < Math.min(SPEED_GAMES, kept.total ?? 0)
  const [more, setMore] = useState<MyGame[] | null>(() => (few ? speedGamesNow(user, speed) : null))
  const [waited, setWaited] = useState(false)
  const waiting = few && !(more && totals) && !waited
  useEffect(() => {
    if (!few) return
    let live = true
    const enough = setTimeout(() => setWaited(true), STATS_WAIT_MS)
    speedGames(user, speed)
      .then((games) => live && setMore(games))
      .catch(() => live && setWaited(true))
    return () => {
      live = false
      clearTimeout(enough)
    }
  }, [few, user, speed])
  const perf = useMemo(() => (more && more.length > kept.games.length ? { ...kept, games: more } : kept), [kept, more])
  const stats = useMemo(() => withTotals(perfStats(perf), totals), [perf, totals])
  const reviewed = useMemo(() => reviewedOf(perf.games, reviews), [perf, reviews])
  const [side, setSide] = useState<'all' | Color>('all')
  // Said beside what's read from some of your games only.
  const last = (perf.total ?? 0) > perf.games.length ? `last ${perf.games.length} games` : null
  const r = stats.results[side]
  const rated = perf.rating != null
  return (
    <>
      {waiting && <StatsSkeleton />}
      {!waiting && (perf.games.length > 0 || totals) && (
        <>
          <section className="home-card profile-stat-card" aria-labelledby="results-head">
            <header className="profile-stat-head">
              <h2 id="results-head">Results</h2>
              {last && !(side === 'all' && totals) && <small className="pf-last">{last}</small>}
              {perf.games.length > 0 && (
                <PillTabs
                  label="Side"
                  value={side}
                  options={[
                    ['all', 'All games'],
                    ['white', 'As White'],
                    ['black', 'As Black'],
                  ]}
                  onChange={setSide}
                />
              )}
              {/* Games with no rating have no card above to close. */}
              {!rated && <CloseStats onClose={onClose} />}
            </header>
            <ResultsRow r={r} />
          </section>
          {phone ? (
            <StatTabs
              label="More stats"
              value={tab}
              onChange={onTab}
              tabs={[
                ['highlights', 'Highlights', <Highlights perf={perf} stats={stats} />],
                ['opponents', 'Opponents', <Opponents stats={stats} last={last} all={Boolean(totals)} average />],
                ...(perf.games.length ? [['accuracy', 'Accuracy', <ReviewAccuracy perf={perf} reviewed={reviewed} count />] as const, ['openings', 'Openings', <Openings perf={perf} />] as const] : []),
              ]}
            />
          ) : (
            <>
              <div className="profile-stat-pair">
                <section className="home-card profile-stat-card" aria-labelledby="highlights-head">
                  <h2 id="highlights-head">Highlights</h2>
                  <Highlights perf={perf} stats={stats} />
                </section>
                <section className="home-card profile-stat-card" aria-labelledby="opponents-head">
                  <h2 id="opponents-head">{perf.source === 'rookahead' ? 'Average level' : 'Average opponent'}</h2>
                  <Opponents stats={stats} last={last} all={Boolean(totals)} />
                </section>
              </div>
              {perf.games.length > 0 && (
                <section className="home-card profile-stat-card" aria-labelledby="reviews-head">
                  <header className="profile-stat-head">
                    <h2 id="reviews-head">From your reviews</h2>
                    <small>{reviewedCount(perf, reviewed)}</small>
                  </header>
                  <ReviewAccuracy perf={perf} reviewed={reviewed} />
                  <Openings perf={perf} />
                </section>
              )}
            </>
          )}
        </>
      )}
    </>
  )
}

/** Games, wins, draws and losses, each with its share, over one bar. */
function ResultsRow({ r }: { r: Results }) {
  return (
    <div className="profile-results">
      <p className="profile-results-nums">
        <span>
          <b>{r.games.toLocaleString('en')}</b>
          <small>{r.games === 1 ? 'game' : 'games'}</small>
        </span>
        <span className="result-dot win">
          <b>{r.won.toLocaleString('en')}</b>
          <small>won · {pct(r.won, r.games)}</small>
        </span>
        <span className="result-dot">
          <b>{r.drawn.toLocaleString('en')}</b>
          <small>drawn · {pct(r.drawn, r.games)}</small>
        </span>
        <span className="result-dot loss">
          <b>{r.lost.toLocaleString('en')}</b>
          <small>lost · {pct(r.lost, r.games)}</small>
        </span>
      </p>
      <span className="result-bar profile-results-bar" aria-hidden>
        {r.won > 0 && <i className="win" style={{ flexGrow: r.won }} />}
        {r.drawn > 0 && <i className="draw" style={{ flexGrow: r.drawn }} />}
        {r.lost > 0 && <i className="loss" style={{ flexGrow: r.lost }} />}
      </span>
    </div>
  )
}

type Stats = ReturnType<typeof perfStats>

function Highlights({ perf, stats }: { perf: Perf; stats: Stats }) {
  const rated = perf.rating != null
  return (
    <ul className="stat-rows">
      {rated && stats.highest && (
        <li>
          <span>Highest rating</span>
          <b>{stats.highest.rating}</b>
          <small>{day(stats.highest.at)}</small>
        </li>
      )}
      {rated && stats.lowest && (
        <li>
          <span>Lowest rating</span>
          <b>{stats.lowest.rating}</b>
          <small>{day(stats.lowest.at)}</small>
        </li>
      )}
      <li>
        <span>Best win</span>
        <b>{stats.bestWin ? stats.bestWin.rating : '–'}</b>
        <small>{stats.bestWin?.name}</small>
      </li>
      <li>
        <span>Longest win streak</span>
        <b>{stats.winStreak}</b>
        <small />
      </li>
      <li>
        <span>Longest losing streak</span>
        <b>{stats.lossStreak}</b>
        <small />
      </li>
    </ul>
  )
}

/** How strong the players you met were. `all`: the first is over every game. `average`: with no heading to say so. */
function Opponents({ stats, last, all, average = false }: { stats: Stats; last: string | null; all: boolean; average?: boolean }) {
  return (
    <ul className="stat-rows two">
      {(['all', 'win', 'draw', 'loss'] as const).map((k) => (
        <li key={k}>
          <span>
            {k === 'all' ? (average ? 'Average' : 'All games') : k === 'win' ? 'In wins' : k === 'draw' ? 'In draws' : 'In losses'}
            {last && !(k === 'all' && all) && <small> · {last}</small>}
          </span>
          <b>{stats.opponents[k] ?? '–'}</b>
        </li>
      ))}
    </ul>
  )
}

const reviewedCount = (perf: Perf, reviewed: Reviewed[]) => `${reviewed.length} of ${(perf.total ?? 0) > perf.games.length ? `your last ${perf.games.length}` : perf.games.length} reviewed`

/** Your accuracy in a rating's games, from your reviews of them, and by phase. `count`: says how many those are. */
function ReviewAccuracy({ perf, reviewed, count = false }: { perf: Perf; reviewed: Reviewed[]; count?: boolean }) {
  const accuracy = averageAccuracy(reviewed)
  const latest = useMemo(() => reviewed.slice(0, PHASE_GAMES), [reviewed])
  const phases = usePhases(latest)
  if (!reviewed.length) return <p className="profile-stat-empty">Review a few of these games and your accuracy shows here, by phase of the game.</p>
  return (
    <>
      <div className="profile-phases">
        <span>
          <small>Accuracy</small>
          <b>{accuracy != null ? accuracy.toFixed(1) : '–'}</b>
        </span>
        {PHASES.map((p) => (
          <span key={p}>
            <small>{PHASE_LABEL[p]}</small>
            <b>{phases === undefined ? <Skel w="40px" h="18px" /> : (phases.accuracy[p]?.toFixed(1) ?? '–')}</b>
          </span>
        ))}
      </div>
      {count && <p className="stat-tabs-note">{reviewedCount(perf, reviewed)}</p>}
    </>
  )
}

/** The openings you play most in a rating's games, and how often you win with them. */
function Openings({ perf }: { perf: Perf }) {
  const openings = useMemo(() => byOpening(perf.games, 5), [perf])
  if (!openings.length) return null
  return (
    <table className="profile-openings">
      <thead>
        <tr>
          <th>Opening</th>
          <th>Games</th>
          <th>Win rate</th>
        </tr>
      </thead>
      <tbody>
        {openings.map((o) => (
          <tr key={o.key}>
            <td title={o.label}>
              <span className="pf-opening">
                <span>{o.label}</span>
                <small>as {o.color === 'white' ? 'White' : 'Black'}</small>
              </span>
            </td>
            <td>{o.games}</td>
            <td>{pct(o.won, o.games)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function StatsSkeleton() {
  return (
    <section className="home-card profile-stat-card skel-group" aria-busy aria-label="Loading your stats">
      <Skel w="90px" h="18px" />
      <Skel w="60%" h="44px" />
      <Skel w="100%" h="8px" />
    </section>
  )
}

/** Every game in one list, newest first and grouped by day, in Home's rows; chips to narrow it. */
function GamesCard({
  games,
  reviews,
  busy,
  phone,
  error,
  onOpen,
}: {
  games: MyGame[]
  reviews: Record<string, CachedReview>
  busy: boolean
  phone: boolean
  error?: string
  onOpen: (game: MyGame, review?: CachedReview) => void
}) {
  const [show, setShow] = useState<Show>('all')
  const [source, setSource] = useState<SourceFilter>('all')
  const pageSize = phone ? PHONE_PAGE : PAGE
  const [shown, setShown] = useState(pageSize)
  const narrowed = useMemo(() => games.filter((g) => source === 'all' || g.source === source), [games, source])
  const filtered = useMemo(() => narrowed.filter((g) => matches(g, show, reviews)), [narrowed, show, reviews])
  // Filtered, a day's heading counts the games that match, and leaves out a rating the other games moved too.
  const narrow = show !== 'all' || source !== 'all'
  // In the list's deps: left open overnight, Today has become Yesterday.
  const today = new Date().toDateString()
  const days = useMemo(
    () => gameDays(filtered.slice(0, shown), narrow ? filtered : games).map((d) => (narrow ? { ...d, rating: null } : d)),
    [filtered, shown, games, narrow, today],
  )
  const count = (s: Show) => narrowed.filter((g) => matches(g, s, reviews)).length
  const sources = (['lichess', 'chesscom', 'rookahead'] as const).filter((s) => games.some((g) => g.source === s))
  const reset = () => setShown(pageSize)

  const chip = (id: Show, label: string) => (
    <button
      key={id}
      role="radio"
      aria-checked={show === id}
      className={`filter-chip ${id === 'all' || id === 'unreviewed' ? 'all' : id} ${show === id ? 'on' : ''}`}
      onClick={() => {
        setShow(id)
        reset()
      }}
    >
      {label}
      {id !== 'all' && !phone && <span className="filter-count">{count(id)}</span>}
    </button>
  )

  if (busy)
    return (
      <section className="home-card games-card skel-group" aria-busy aria-label="Loading your games">
        <header className="home-card-head games-toolbar">
          <span className="filter-chips">
            {[44, 118, 74, 84, 76].map((w, i) => (
              <Skel key={i} w={`${w}px`} h="30px" className="skel-pill" />
            ))}
          </span>
        </header>
        <GameDaysSkeleton rows={8} />
      </section>
    )

  return (
    <section className="home-card games-card" aria-labelledby="games-head">
      {/* Where from in a row of its own, so the chips' changing counts below never move it. */}
      <header className="home-card-head profile-games-head">
        <h2 id="games-head">Games</h2>
        <span className="profile-games-count">{narrowed.length}</span>
        {sources.length > 1 && (
          <PillTabs
            className="profile-games-where"
            label="Where from"
            value={source}
            options={(['all', ...sources] as const).map((s) => [s, s === 'all' ? 'Everywhere' : s === 'lichess' ? 'Online' : s === 'rookahead' ? 'Cassie' : SOURCE_LABEL[s]] as const)}
            onChange={(s) => {
              setSource(s)
              reset()
            }}
          />
        )}
      </header>
      <div className="home-card-head games-toolbar">
        <div className="filter-chips" role="radiogroup" aria-label="Show">
          {chip('all', 'All')}
          {chip('unreviewed', phone ? 'To review' : 'Not reviewed')}
          {chip('win', phone ? 'Won' : 'Wins')}
          {chip('loss', phone ? 'Lost' : 'Losses')}
          {chip('draw', phone ? 'Drawn' : 'Draws')}
        </div>
      </div>
      {error && <p className="games-error">{error}</p>}
      {days.length ? (
        <GameDays days={days} reviews={reviews} onOpen={onOpen} />
      ) : (
        <div className="games-empty">
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d="M4 5h16l-6 7.5V19l-4-2v-4.5z" />
          </svg>
          <p>
            <strong>{show === 'unreviewed' ? 'Every one of these games is reviewed' : 'No games match'}</strong>
            <span>Try another filter, or All.</span>
          </p>
        </div>
      )}
      {filtered.length > shown && (
        <button className="btn ghost games-older" onClick={() => setShown((n) => n + pageSize)}>
          Show older games
        </button>
      )}
    </section>
  )
}
