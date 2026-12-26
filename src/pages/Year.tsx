import { useCallback, useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { BrandHead } from '../components/BrandHead'
import { wantPost } from '../components/FeedPost'
import { Link } from '../components/Link'
import { PostWindow } from '../components/PostWindow'
import { cardsOf, isPale, YearCard } from '../components/YearCards'
import { Cassie } from '../components/YearCassie'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { ACCOUNTS_ENABLED, useAccount } from '../lib/account'
import * as chesscom from '../lib/chesscom'
import { download } from '../lib/download'
import { useFeed } from '../lib/feed'
import { rewindThing, type Thing } from '../lib/feedThings'
import { inApp } from '../lib/install'
import * as lichess from '../lib/lichess'
import { lichessNow } from '../lib/lichessAuth'
import { canSharePicture, openInBrowser } from '../lib/nativeApp'
import { SITE } from '../lib/pageMeta'
import { pieceUrls } from '../lib/render'
import { navigate } from '../lib/router'
import type { Settings } from '../lib/settings'
import { fromChesscomGame, fromLichessGame, YEAR, yearOf, type Clip, type Year, type YearGame, type YearSite } from '../lib/year'
import { yearCounter } from '../lib/yearCount'
import { yearPicture } from '../lib/yearPicture'
import { CARD_COLOR, type CardId } from '../lib/yearPost'
import { WAITING } from '../lib/yearWords'
import '../year.css'

// "Your 2026 rewind" (/2026): a username, no account, and the year on cards that move on by themselves, each one a picture
// to share. It has the window to itself. /2026?chesscom=<name> (or ?lichess=) starts with that name.

const SITES: Record<YearSite, string> = { chesscom: 'Chess.com', lichess: 'Lichess' }
/** How long each card stays, in ms. */
const STAY: Record<CardId, number> = { games: 6000, rating: 6000, opening: 6500, hour: 6500, best: 7000, worst: 8000, you: Infinity }
/** Between a board's moves, and before its first. */
const MOVE_MS = 430
const SLOW_MOVE_MS = 680
const FIRST_MS = 800
/** The loading screen's shortest, so it isn't a flash; and how long before Cassie starts to talk. */
const READ_MIN_MS = 900
const TALK_AFTER_MS = 5000
const TALK_MS = 3800

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** The last year read, so coming back to it is instant. */
let kept: Year | null = null

async function readYear(site: YearSite, name: string, onCount: (n: number) => void, signal: AbortSignal): Promise<Year | null> {
  const games: YearGame[] = []
  let written = name
  const add = (more: YearGame[]) => {
    games.push(...more)
    onCount(games.length)
  }
  const same = (n?: string) => n?.toLowerCase() === name.toLowerCase()
  if (site === 'chesscom') {
    await chesscom.fetchYear(
      name,
      YEAR,
      (list) => {
        if (list[0]) written = same(list[0].white.username) ? list[0].white.username : list[0].black.username
        add(list.map((g) => fromChesscomGame(g, name)))
      },
      signal,
    )
  } else {
    // Lichess sends you your own games faster when it knows it's you.
    const link = lichessNow()
    await lichess.fetchYear(
      name,
      YEAR,
      (list) => {
        const { white, black } = list[0]?.players ?? {}
        written = [white?.user?.name, black?.user?.name].find(same) ?? written
        add(list.map((g) => fromLichessGame(g, name)))
      },
      same(link?.username) ? link!.token : undefined,
      signal,
    )
  }
  return yearOf(games, site, written)
}

interface Props {
  settings: Settings
  updateSettings: (patch: Partial<Settings>) => void
}

export function YearPage({ settings, updateSettings }: Props) {
  const [asked] = useState(() => {
    const query = new URLSearchParams(location.search)
    const site: YearSite = query.has('lichess') || (!query.has('chesscom') && !settings.chesscomUser && Boolean(settings.lichessUser)) ? 'lichess' : 'chesscom'
    return { site, name: query.get(site) ?? '' }
  })
  const [site, setSite] = useState(asked.site)
  const [name, setName] = useState(asked.name || (asked.site === 'lichess' ? settings.lichessUser : settings.chesscomUser))
  const [reading, setReading] = useState<number | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [open, setOpen] = useState<{ year: Year; pieces: Record<string, string> } | null>(null)
  const stop = useRef<AbortController | null>(null)
  const field = useRef<HTMLInputElement>(null)
  useEffect(() => () => stop.current?.abort(), [])

  // The cards are a step of their own, so a phone's Back closes them rather than leaving.
  useEffect(() => {
    const back = () => {
      stop.current?.abort()
      setReading(null)
      setOpen(null)
    }
    window.addEventListener('popstate', back)
    return () => window.removeEventListener('popstate', back)
  }, [])

  const start = useCallback(async (from: YearSite, who: string) => {
    const user = who.trim().replace(/^@/, '')
    if (!user) return
    stop.current?.abort()
    const now = (stop.current = new AbortController())
    setProblem(null)
    setReading(0)
    try {
      const had = kept?.site === from && kept.name.toLowerCase() === user.toLowerCase() ? kept : null
      const [year, pieces] = await Promise.all([
        had ?? readYear(from, user, (n) => !now.signal.aborted && setReading(n), now.signal),
        pieceUrls(),
        document.fonts.load("800 40px 'Elms Sans Variable'"),
        document.fonts.load("600 20px 'Cabin Variable'"),
        had || still() ? null : new Promise((done) => setTimeout(done, READ_MIN_MS)),
      ])
      if (now.signal.aborted) return
      setReading(null)
      if (!year) return setProblem(`${user} has no games in ${YEAR}.`)
      kept = year
      history.pushState({ inApp: true }, '', location.href)
      setOpen({ year, pieces })
    } catch (e) {
      if (now.signal.aborted) return
      setReading(null)
      setProblem(e instanceof TypeError ? `Couldn’t reach ${SITES[from]}. Check your connection and try again.` : (e as Error).message)
    }
  }, [])

  // Opened with a name in the address: straight to it.
  useEffect(() => {
    if (asked.name) void start(asked.site, asked.name)
  }, [asked, start])

  const choose = (next: YearSite) => {
    setSite(next)
    setProblem(null)
    // Your name there, unless something else was typed.
    const mine = { chesscom: settings.chesscomUser, lichess: settings.lichessUser }
    if (!name || name === mine[site]) setName(mine[next])
  }

  if (open) return <Story {...open} settings={settings} updateSettings={updateSettings} onClose={() => history.back()} />
  return (
    <div className="year-start" data-theme="dark">
      <div className="year-page">
        <BrandHead />
        <Link to="/" className="year-home">
          <Icon d="M15 5l-7 7 7 7" />
          Home
        </Link>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (name.trim()) void start(site, name)
            else field.current?.focus()
          }}
        >
          <svg className="year-cassie" viewBox="0 0 100 104" aria-hidden>
            <Cassie mood="plain" />
          </svg>
          <h1>Your {YEAR} rewind</h1>
          {reading === null ? (
            <>
              <div className="year-sites" role="group" aria-label="Where you play">
                {(['chesscom', 'lichess'] as const).map((s) => (
                  <button key={s} type="button" aria-pressed={site === s} onClick={() => choose(s)}>
                    {SITES[s]}
                  </button>
                ))}
              </div>
              <input ref={field} value={name} onChange={(e) => setName(e.target.value)} placeholder="Your username" aria-label={`Your ${SITES[site]} username`} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={40} enterKeyHint="go" />
              <button className="year-go">
                Show me my year
              </button>
              {problem && (
                <p className="year-problem" role="alert">
                  {problem}
                </p>
              )}
            </>
          ) : (
            <Reading
              count={reading}
              onCancel={() => {
                stop.current?.abort()
                setReading(null)
              }}
            />
          )}
        </form>
      </div>
    </div>
  )
}

function Reading({ count, onCancel }: { count: number; onCancel: () => void }) {
  const [talk, setTalk] = useState(-1)
  useEffect(() => {
    const t = setTimeout(() => setTalk((n) => n + 1), talk < 0 ? TALK_AFTER_MS : TALK_MS)
    return () => clearTimeout(t)
  }, [talk])
  return (
    <div className="year-reading">
      <p>{count ? `Reading ${count.toLocaleString('en-US')} ${count === 1 ? 'game' : 'games'}…` : 'Finding your games…'}</p>
      <p className="year-talk" key={talk}>
        {talk >= 0 && WAITING[talk % WAITING.length]}
      </p>
      <button type="button" onClick={onCancel}>
        Cancel
      </button>
    </div>
  )
}

/** Counts up to `n` as the card arrives. */
function useCount(host: RefObject<HTMLElement | null>, at: number) {
  useEffect(() => {
    const text = host.current?.querySelector('.year-card.live .year-count')
    const last = text?.textContent ?? ''
    const digits = /[\d,]+$/.exec(last)?.[0]
    const n = Number(digits?.replace(/,/g, ''))
    if (!text || !digits || !n || still()) return
    const began = performance.now()
    let frame = 0
    const tick = (now: number) => {
      const k = Math.min(1, Math.max(0, now - began) / 900)
      text.textContent = k < 1 ? last.replace(digits, Math.round(n * (1 - (1 - k) ** 3)).toLocaleString('en-US')) : last
      if (k < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      text.textContent = last
    }
  }, [host, at])
}

const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden>
    <path d={d} />
  </svg>
)

/** Post to feed, for a card of your own year: the name it's of is the one you've linked. Null for anyone else's. */
function usePosting(id: CardId, year: Year, settings: Settings, updateSettings: Props['updateSettings']) {
  const { status } = useAccount()
  const field = year.site === 'chesscom' ? 'chesscomUser' : 'lichessUser'
  const linked = settings[field].trim().toLowerCase()
  const guest = status === 'guest'
  // A guest who hasn't linked one says it's theirs by posting it.
  const own = ACCOUNTS_ENABLED && (linked ? linked === year.name.toLowerCase() : guest)
  const { shared, may } = useFeed('everyone', own && !guest)
  const [thing, setThing] = useState<Thing | null>(null)
  if (!own) return null
  const now = rewindThing(id, year)
  const post = shared?.[now.key]
  const press = () => {
    if (post) {
      wantPost(post)
      return navigate('/feed')
    }
    if (!guest) return setThing(now)
    // They come back to it with an account, and the name goes with them.
    if (!linked) updateSettings({ [field]: year.name })
    navigate(`/signup?next=${encodeURIComponent(`/${YEAR}?${year.site}=${encodeURIComponent(year.name)}`)}`)
  }
  // Out of the story, whose buttons have a look of their own.
  const window = thing && createPortal(<PostWindow start={thing} things={null} may={may} games={[]} theme={settings.boardTheme} onClose={() => setThing(null)} />, document.body)
  return { posted: !!post, press, window }
}

/** A window is over the story: it waits, and the keys are the window's. */
const covered = () => !!document.querySelector('dialog[open]')

function Story({ year, pieces, settings, updateSettings, onClose }: Props & { year: Year; pieces: Record<string, string>; onClose: () => void }) {
  const phone = useMediaQuery('(max-width: 700px)')
  const [cards] = useState(() => cardsOf(year))
  const [at, setAt] = useState(0)
  const [step, setStep] = useState(0)
  const [note, setNote] = useState<string | null>(null)
  const host = useRef<HTMLDivElement>(null)
  const id = cards[at]
  const last = at === cards.length - 1
  const go = useCallback((n: number) => setAt((was) => Math.max(0, Math.min(cards.length - 1, was + n))), [cards])
  useCount(host, at)

  // Four totals a day, with no one's name (lib/yearCount.ts).
  const [count] = useState(yearCounter)
  useEffect(() => count('started'), [count])
  useEffect(() => {
    if (last) count('finished')
  }, [count, last])

  // The board plays its moves as its card arrives.
  const clip: Clip | undefined = id === 'opening' || id === 'best' || id === 'worst' ? year[id]?.clip : undefined
  const [playing, setPlaying] = useState(at)
  if (playing !== at) {
    setPlaying(at)
    setStep(0)
  }
  useEffect(() => {
    if (!clip || step >= clip.moves.length) return
    const t = setTimeout(() => setStep(still() ? clip.moves.length : step + 1), still() ? 0 : step ? (clip.moves.length > 7 ? MOVE_MS : SLOW_MOVE_MS) : FIRST_MS)
    return () => clearTimeout(t)
  }, [clip, step])

  // It moves on by itself. Holding it, or pointing at the card or its buttons, waits.
  const held = useRef(false)
  const mouse = useRef<[number, number] | null>(null)
  useEffect(() => {
    const bar = host.current?.querySelectorAll<HTMLElement>('.year-bars i')[at]
    if (!bar || still()) return
    let gone = 0
    let before = performance.now()
    let frame = requestAnimationFrame(function tick(now) {
      const over = !phone && mouse.current && document.elementFromPoint(...mouse.current)?.closest('.year-card.live, .year-acts')
      const busy = held.current || over || covered() || document.hidden || host.current?.querySelector('.year-acts :focus-visible')
      if (!busy) gone += Math.min(500, now - before)
      before = now
      bar.style.width = `${Math.min(1, gone / STAY[cards[at]]) * 100}%`
      if (gone >= STAY[cards[at]]) return go(1)
      frame = requestAnimationFrame(tick)
    })
    return () => {
      cancelAnimationFrame(frame)
      bar.style.width = ''
    }
  }, [at, cards, go, phone])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (covered()) return
      if (e.key === 'ArrowRight') go(1)
      else if (e.key === 'ArrowLeft') go(-1)
      else if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [go, onClose])

  // Each card's picture is drawn while you look at it, so Share opens at once (browsers want it to follow the tap).
  const pictures = useRef(new Map<CardId, Promise<File>>())
  const picture = useCallback(
    (card: CardId) => {
      const had = pictures.current.get(card)
      if (had) return had
      const file = yearPicture(card, year, pieces, `my-${YEAR}-rewind-${cards.indexOf(card) + 1}.png`)
      pictures.current.set(card, file)
      file.catch(() => pictures.current.delete(card))
      return file
    },
    [cards, pieces, year],
  )
  const [shares, setShares] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => void picture(id).then((f) => setShares(canSharePicture(f)), () => {}), 700)
    return () => clearTimeout(t)
  }, [id, picture])

  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const tell = (text: string) => {
    setNote(text)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setNote(null), 2200)
  }
  const app = inApp()
  const save = async () => {
    try {
      const file = await picture(id)
      download(file, file.name)
      count('saved')
    } catch {
      tell('Couldn’t draw the picture. Try again.')
    }
  }
  const share = async () => {
    // The Android app can't pass a picture on, so the page opens in Chrome, which can.
    if (app) return void openInBrowser(`${SITE}/${YEAR}?${year.site}=${encodeURIComponent(year.name)}`)
    try {
      if (shares) {
        await navigator.share({ files: [await picture(id)], text: `My ${YEAR} chess rewind. Yours: ${SITE}/${YEAR}` })
        return count('shared')
      }
      // No share sheet here: on the clipboard, to paste into a chat or a post.
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': picture(id) })])
      count('shared')
      tell('Copied. Paste it anywhere.')
    } catch (e) {
      // Closed without sharing.
      if ((e as Error)?.name === 'AbortError') return
      await save()
    }
  }
  const posting = usePosting(id, year, settings, updateSettings)
  const verb = shares || app ? 'Share' : 'Copy'

  return (
    <div
      className={`year-story ${isPale(id) ? 'pale' : ''}`}
      style={{ '--now': CARD_COLOR[id] } as CSSProperties}
      ref={host}
      onPointerMove={(e) => (mouse.current = e.pointerType === 'mouse' ? [e.clientX, e.clientY] : null)}
      onPointerLeave={() => (mouse.current = null)}
    >
      <div className="year-bars">
        {cards.map((c, i) => (
          <button key={c} className={i < at || (last && i === at) ? 'done' : ''} aria-label={`Card ${i + 1} of ${cards.length}`} aria-current={i === at} onClick={() => setAt(i)}>
            <i />
          </button>
        ))}
      </div>
      {cards.map((c, i) => {
        const away = i - at
        if (Math.abs(away) > 2) return null
        const side = away !== 0
        return (
          <div key={c} className={`year-card ${side ? 'side' : 'live'}`} style={{ '--away': away, '--shown': Math.abs(away) > 1 ? 0 : side ? 0.38 : 1, pointerEvents: Math.abs(away) > 1 ? 'none' : undefined } as CSSProperties} aria-hidden={side} onClick={side ? () => setAt(i) : undefined}>
            <YearCard id={c} y={year} pieces={pieces} bare={phone} step={side ? undefined : step} />
          </div>
        )
      })}
      {phone ? (
        [-1, 1].map((way) => (
          <button
            key={way}
            className={`year-tap ${way < 0 ? 'back' : ''}`}
            aria-label={way < 0 ? 'Previous card' : 'Next card'}
            onPointerDown={() => (held.current = true)}
            onPointerUp={() => (held.current = false)}
            onPointerCancel={() => (held.current = false)}
            onPointerLeave={() => (held.current = false)}
            onContextMenu={(e) => e.preventDefault()}
            onClick={() => go(way)}
          />
        ))
      ) : (
        <>
          <button className="year-round back" aria-label="Previous card" disabled={!at} onClick={() => go(-1)}>
            <Icon d="M15 5l-7 7 7 7" />
          </button>
          <button className="year-round" aria-label="Next card" disabled={last} onClick={() => go(1)}>
            <Icon d="M9 5l7 7-7 7" />
          </button>
        </>
      )}
      <button className="year-round close" aria-label="Close" onClick={onClose}>
        <Icon d="M6 6l12 12M18 6L6 18" />
      </button>
      <div className="year-acts">
        <button className="share" onClick={() => void share()}>
          <Icon d={shares || app ? 'M12 15V4M7.5 8.5L12 4l4.5 4.5M5 13v6h14v-6' : 'M9 9h10v11H9ZM15 9V4H5v11h4'} />
          <span>{phone && posting ? verb : `${verb} ${last ? 'my year' : 'this card'}`}</span>
        </button>
        {posting && (
          <button className="to-feed" onClick={posting.press}>
            <Icon d={posting.posted ? 'M5 12.5l4.5 4.5L19 7.5' : 'M12 5v14M5 12h14'} />
            <span>{!posting.posted ? 'Post to feed' : phone ? 'See it' : 'See it on the feed'}</span>
          </button>
        )}
        {!app && (
          <button className="save" aria-label="Save picture" onClick={() => void save()}>
            <Icon d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19h14" />
            <span>Save picture</span>
          </button>
        )}
      </div>
      <p className={`year-note ${note ? 'on' : ''}`} role="status">
        {note}
      </p>
      {posting?.window}
    </div>
  )
}
