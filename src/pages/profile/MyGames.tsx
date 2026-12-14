// My games (/profile/games): every game of yours, searched and filtered, and the ones you add yourself.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AddGameDialog } from '../../components/AddGameDialog'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { MenuButton } from '../../components/GearMenu'
import { GameDays, GameDaysSkeleton } from '../../components/HomeGames'
import { PencilIcon, SolidIcon } from '../../components/NavIcons'
import { PageHeader } from '../../components/PageHeader'
import { DOTS, PLUS, SEARCH } from '../../components/PeopleIcons'
import { PillTabs } from '../../components/PillTabs'
import { WindowDialog } from '../../components/WindowDialog'
import { useAccount } from '../../lib/account'
import { loadAdded, removeAdded, type AddedGame } from '../../lib/addedGames'
import { gameDays } from '../../lib/homeGames'
import { ALL, chosen, filterGames, narrowed, SOURCE_NAME, sourcesIn, speedsIn, type Filters } from '../../lib/gameFilters'
import { fromAdded, type MyGame } from '../../lib/myGames'
import type { CachedReview } from '../../lib/reviewCache'
import type { Settings } from '../../lib/settings'
import { SPEED_LABEL } from '../../lib/speed'

const PAGE = 40
/** A phone shows a few at a time, so it has a much shorter list to draw before the page can open. */
const PHONE_PAGE = 15
/** How long a game you've just added stays lit. */
const FRESH_MS = 1800

const SLIDERS = (
  <svg className="line" viewBox="0 0 24 24" aria-hidden>
    <path d="M3 7.5h9.2M18.8 7.5H21M3 16.5h2.2M11.8 16.5H21" />
    <circle cx="15.5" cy="7.5" r="3.1" />
    <circle cx="8.5" cy="16.5" r="3.1" />
  </svg>
)

interface Props {
  games: MyGame[]
  reviews: Record<string, CachedReview>
  /** Still fetching, with none to show. */
  busy: boolean
  phone: boolean
  error?: string
  settings: Settings
  /** In the list's place when you have none: the way to bring them in. */
  none: ReactNode
  onOpen: (game: MyGame, review?: CachedReview) => void
}

export function MyGames({ games, reviews, busy, phone, error, settings, none, onOpen }: Props) {
  const { username } = useAccount()
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState<Filters>(ALL)
  const [filtering, setFiltering] = useState(false)
  const [adding, setAdding] = useState<'new' | AddedGame | null>(null)
  const [removing, setRemoving] = useState<MyGame | null>(null)
  const [fresh, setFresh] = useState<string | null>(null)
  const pageSize = phone ? PHONE_PAGE : PAGE
  const [shown, setShown] = useState(pageSize)
  const list = useRef<HTMLElement>(null)

  const narrow = narrowed(filters) || search.trim() !== ''
  const filtered = useMemo(() => (narrow ? filterGames(games, filters, search, reviews) : games), [games, filters, search, reviews, narrow])
  // In the list's deps: left open overnight, Today has become Yesterday.
  const today = new Date().toDateString()
  // Narrowed, a day's heading counts the games that match, and leaves out a rating the other games moved too.
  const days = useMemo(
    () => gameDays(filtered.slice(0, shown), narrow ? filtered : games).map((d) => (narrow ? { ...d, rating: null } : d)),
    [filtered, shown, games, narrow, today],
  )
  const change = (to: Filters) => {
    setFilters(to)
    setShown(pageSize)
  }
  const clear = () => {
    change(ALL)
    setSearch('')
  }

  // One just added can be far down the list, by the day it was played: go to it, and light it up.
  useEffect(() => {
    if (!fresh) return
    list.current?.querySelector('li.fresh')?.scrollIntoView({ block: 'center' })
    const out = setTimeout(() => setFresh(null), FRESH_MS)
    return () => clearTimeout(out)
  }, [fresh])
  const saved = (game: AddedGame, review: boolean) => {
    setAdding(null)
    const row = fromAdded(game)
    if (review) return onOpen(row, reviews[row.key])
    clear()
    setShown(Math.max(pageSize, games.filter((g) => g.id !== game.id && g.endedAt > game.playedAt).length + 1))
    setFresh(game.id)
  }

  const menu = (g: MyGame) =>
    g.id && (
      <MenuButton
        className="icon-btn my-game-dots"
        name="More"
        icon={DOTS}
        rows={[
          { label: 'Edit details', icon: <PencilIcon />, onClick: () => setAdding(loadAdded().find((a) => a.id === g.id) ?? null) },
          { label: 'Remove', icon: <SolidIcon name="bin" />, onClick: () => setRemoving(g) },
        ]}
      />
    )
  const plus = (
    <button className="btn line-btn round my-games-add" onClick={() => setAdding('new')} aria-label="Add game" title="Add game">
      {PLUS}
    </button>
  )
  const empty = !games.length && !busy

  return (
    <div className="home-page">
      <PageHeader phoneOnly back="/profile" phoneTitle="My games">
        {plus}
      </PageHeader>
      <main className="profile games-page pf-page my-games">
        {!phone && (
          <div className="my-games-top">
            <h1>My games</h1>
            {plus}
          </div>
        )}
        {empty ? (
          none
        ) : (
          <>
            <div className="my-games-bar">
              <label>
                {SEARCH}
                <input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value)
                    setShown(pageSize)
                  }}
                  placeholder="Search player or opening"
                  aria-label="Search player or opening"
                  spellCheck={false}
                  autoComplete="off"
                  enterKeyHint="search"
                />
              </label>
              <button className={`icon-btn ${narrowed(filters) ? 'on' : ''}`} onClick={() => setFiltering(true)} aria-label="Filters" title="Filters">
                {SLIDERS}
              </button>
            </div>
            {narrowed(filters) && (
              <div className="my-games-on">
                {chosen(filters).map(([key, label]) => (
                  <button key={key} className="my-games-pill" onClick={() => change({ ...filters, [key]: 'all' })} aria-label={`Remove ${label}`}>
                    {label}
                    <span aria-hidden>✕</span>
                  </button>
                ))}
                <button className="link-btn" onClick={() => change(ALL)}>
                  Clear all
                </button>
              </div>
            )}
            <section ref={list} className={`home-card games-card ${busy ? 'skel-group' : ''}`} aria-label="Games" aria-busy={busy || undefined}>
              {error && <p className="games-error">{error}</p>}
              {busy ? (
                <GameDaysSkeleton rows={8} />
              ) : days.length ? (
                <GameDays days={days} reviews={reviews} onOpen={onOpen} menu={menu} fresh={fresh} />
              ) : (
                <div className="games-empty">
                  <p>
                    <strong>No games match</strong>
                  </p>
                  <button className="btn line-btn" onClick={clear}>
                    Clear all
                  </button>
                </div>
              )}
              {!busy && filtered.length > shown && (
                <button className="btn ghost games-older" onClick={() => setShown((n) => n + pageSize)}>
                  Show older games
                </button>
              )}
            </section>
          </>
        )}
      </main>
      {filtering && <FiltersDialog filters={filters} games={games} onApply={change} onClose={() => setFiltering(false)} />}
      {adding && <AddGameDialog settings={settings} username={username} games={games} edit={adding === 'new' ? undefined : adding} onSaved={saved} onClose={() => setAdding(null)} />}
      {removing && (
        <ConfirmDialog
          title="Remove this game?"
          confirm="Remove"
          danger
          onConfirm={() => {
            removeAdded(removing.id!)
            setRemoving(null)
          }}
          onClose={() => setRemoving(null)}
        >
          <p>Your game against {removing[removing.color === 'white' ? 'black' : 'white'].name} leaves My games.</p>
        </ConfirmDialog>
      )}
    </div>
  )
}

/** The choices that narrow the list; nothing changes until they're applied. */
function FiltersDialog({ filters, games, onApply, onClose }: { filters: Filters; games: MyGame[]; onApply: (f: Filters) => void; onClose: () => void }) {
  const [pick, setPick] = useState(filters)
  const speeds = speedsIn(games)
  const sources = sourcesIn(games)
  const row = <K extends keyof Filters>(key: K, label: string, options: (readonly [Filters[K], string])[]) => (
    <div className="add-game-field">
      <span aria-hidden>{label}</span>
      <PillTabs large label={label} value={pick[key]} options={options} onChange={(v) => setPick((p) => ({ ...p, [key]: v }))} />
    </div>
  )
  return (
    <WindowDialog title="Filters" className="filters-dialog" onClose={onClose}>
      <div className="add-game">
        {row('result', 'Result', [['all', 'All'], ['win', 'Wins'], ['loss', 'Losses'], ['draw', 'Draws']])}
        {row('review', 'Review', [['all', 'All'], ['to', 'To review'], ['done', 'Reviewed']])}
        {speeds.length > 1 && row('speed', 'Speed', [['all', 'All'], ...speeds.map((s) => [s, SPEED_LABEL[s]] as const)])}
        {sources.length > 1 && row('source', 'Where from', [['all', 'Everywhere'], ...sources.map((s) => [s, SOURCE_NAME[s]] as const)])}
        {row('when', 'Played', [['all', 'All time'], ['week', 'This week'], ['month', 'This month']])}
        <div className="add-game-foot">
          <button className="btn line-btn" disabled={!narrowed(pick)} onClick={() => setPick(ALL)}>
            Clear all
          </button>
          <button
            className="btn accent-btn"
            onClick={(e) => {
              onApply(pick)
              e.currentTarget.closest('dialog')?.close()
            }}
          >
            Apply
          </button>
        </div>
      </div>
    </WindowDialog>
  )
}
