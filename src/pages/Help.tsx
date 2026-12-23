import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { BadgeMark } from '../components/BadgeMark'
import { ClassIcon } from '../components/ClassIcon'
import { CoachFace } from '../components/CoachFace'
import { PersonFace } from '../components/Friends'
import { HelpTaskWindow } from '../components/HelpTasks'
import { RookWatch } from '../components/HomeArt'
import { InviteWindow } from '../components/InviteWindow'
import { Link } from '../components/Link'
import { PageHeader } from '../components/PageHeader'
import { TICK } from '../components/PeopleIcons'
import { Sticker, StickerGap } from '../components/Stickers'
import { TestAppSteps } from '../components/TestApp'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { accountNow } from '../lib/account'
import { startKnight } from '../lib/boardKnight'
import { BADGE_NAME, type BadgeKind } from '../lib/badges'
import { openFeedback } from '../lib/feedback'
import { useHelpPeople, type HelpPeople, type HelpTask } from '../lib/help'
import { inApp } from '../lib/install'
import { profilePath } from '../lib/publicProfile'
import type { Settings } from '../lib/settings'
import type { StickerPiece } from '../lib/stickerShapes'
import { logUse, sendUse } from '../lib/usage'
import '../boardKnight.css'

// Help us get better (/help): the ways to help on one side, what you get for it on the other, and the people who did
// (hidden while there's nobody). On the blog's board, its knight hunting pawns in the room around the cards.

const TITLE = 'Help us get better'
const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })

type Opened = HelpTask | 'tester' | 'invite'

export function HelpPage({ settings }: { settings: Settings }) {
  const phone = useMediaQuery('(max-width: 1140px)')
  const [open, setOpen] = useState<Opened | null>(null)
  const people = useHelpPeople()
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => logUse('help', 'page'), [])
  useEffect(
    () =>
      startKnight(host.current!, {
        solid: '.help-title > *, .home-card',
        knight: '<span class="card-piece knight white"></span>',
        pawn: '<span class="card-piece pawn black"></span>',
      }),
    [phone],
  )
  const show = (what: Opened) => {
    logUse('help', what)
    setOpen(what)
  }
  const close = () => setOpen(null)

  return (
    <div className="home-page">
      <PageHeader phoneOnly back="/" phoneTitle={TITLE} />
      <div className="help-page knight-host" ref={host}>
        {/* A phone has the page's name in its bar, and a strip of the board under it. */}
        <header className="help-title">
          {!phone && (
            <>
              <span>
                <CoachFace happy={false} moodKey="help" />
              </span>
              <h1>{TITLE}</h1>
            </>
          )}
        </header>
        <main className="help">
          <Ways onOpen={show} />
          <Rewards />
          <Made people={people.made} />
          <First people={people.first} />
        </main>
      </div>
      {open === 'tester' ? <TestAppSteps onClose={close} /> : open === 'invite' ? <InviteWindow onClose={close} /> : open && <HelpTaskWindow task={open} settings={settings} onClose={close} />}
    </div>
  )
}

/** The donate page is outside the app: the press is noted before it goes, unless it's opened beside this page. */
function toDonate(e: MouseEvent<HTMLAnchorElement>) {
  logUse('help', 'donate')
  if (e.metaKey || e.ctrlKey || e.shiftKey || accountNow().status !== 'signed-in') return
  e.preventDefault()
  void sendUse().then(() => location.assign('/donate'))
}

/** Launch the app, then a tile each. In the app there's nobody to ask to install it, and it doesn't ask for money. */
function Ways({ onOpen }: { onOpen: (what: Opened) => void }) {
  const app = inApp()
  const tile = (title: string, line: string, art: ReactNode, onClick: () => void, look = '') => (
    <button className="home-card home-tile" onClick={onClick}>
      <strong>{title}</strong>
      <small>{line}</small>
      <span className={`home-tile-art ${look}`}>{art}</span>
    </button>
  )
  return (
    <section className="help-ways" aria-label="Ways to help">
      {!app && (
        <section className="home-card help-app" aria-labelledby="help-app">
          <header>
            <h2 id="help-app">Launch the app</h2>
            <small>We need Android testers</small>
          </header>
          <button className="btn" onClick={() => onOpen('tester')} aria-haspopup="dialog">
            Become a tester
          </button>
        </section>
      )}
      <div className="home-grid">
        {tile('Train the coach', 'Explain a move', <RookWatch />, () => onOpen('coach'), 'tile-rook')}
        {tile('Tune the verdicts', 'Right or wrong?', VERDICTS, () => onOpen('verdict'))}
        {tile('Design with us', 'Send your idea', <DesignArt />, () => {
          logUse('help', 'design')
          openFeedback('idea')
        })}
        {!app && (
          <a className="home-card home-tile" href="/donate" onClick={toDonate}>
            <strong>Keep it running</strong>
            <small>Servers and tools</small>
            <span className="home-tile-art">{HEART}</span>
          </a>
        )}
        <button className="home-card home-tile help-friends" onClick={() => onOpen('invite')} aria-haspopup="dialog">
          <strong>Bring your friends</strong>
          <small>Bring three, get the badge</small>
          <span className="btn">Invite a friend</span>
          <span className="home-tile-art">
            <Sticker piece="king" />
            {FRIENDS.map((piece) => (
              <span key={piece}>
                <StickerGap piece={piece} />
                <Sticker piece={piece} />
              </span>
            ))}
          </span>
        </button>
      </div>
    </section>
  )
}

/** Who comes to join the king, one after another. */
const FRIENDS: StickerPiece[] = ['knight', 'bishop', 'pawn']

const PERKS = ['An exclusive seat in the club', 'A Discord role and private channel', 'See new features first', 'A say in what we build next', 'Your name on this page']
const BADGES: { kind: BadgeKind; name: string; how: string }[] = [
  { kind: 'tester', name: 'Tester', how: 'Test the app for two weeks' },
  { kind: 'bug', name: 'Bug hunter', how: 'Report a bug we fix' },
  { kind: 'crew', name: BADGE_NAME.crew, how: 'Bring three friends' },
  { kind: 'supporter', name: 'Supporter', how: 'Donate any amount' },
  { kind: 'first', name: 'First five', how: 'Our first five supporters' },
]

function Rewards() {
  const badges = inApp() ? BADGES.slice(0, 3) : BADGES
  return (
    <section className="home-card help-rewards" aria-labelledby="help-rewards">
      <h2 id="help-rewards">Rewards</h2>
      <div className="help-club">
        <BadgeMark badge={{ kind: 'castle', no: null }} />
        <div>
          <strong>The Castle</strong>
          <small>For people who make it better</small>
        </div>
      </div>
      <ul className="help-perks">
        {PERKS.map((p) => (
          <li key={p}>
            {TICK}
            {p}
          </li>
        ))}
      </ul>
      <ul className="help-badges">
        {badges.map(({ kind, name, how }) => (
          <li key={kind}>
            <BadgeMark badge={{ kind, no: null }} small />
            <strong>{name}</strong>
            <small>{how}</small>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Whose help was used, and what changed. */
function Made({ people }: { people: HelpPeople['made'] }) {
  if (!people.length) return null
  return (
    <section className="home-card help-made" aria-labelledby="help-made">
      <h2 id="help-made">They made it better</h2>
      <ul>
        {people.map((p) => (
          <li key={`${p.username} ${p.what} ${p.day}`}>
            <PersonFace name={p.username} url={p.avatarUrl} />
            <div>
              <span>
                <Link to={profilePath(p.username)}>{p.username}</Link>
                <BadgeMark badge={{ kind: 'castle', no: null }} small />
              </span>
              <small>{p.what}</small>
            </div>
            <time dateTime={p.day}>{DAY.format(new Date(`${p.day}T12:00:00`))}</time>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** The first five supporters, remembered. */
function First({ people }: { people: HelpPeople['first'] }) {
  if (!people.length) return null
  return (
    <section className="home-card help-first" aria-labelledby="help-first">
      <h2 id="help-first">They stood beside us first</h2>
      <ul>
        {people.map((p) => (
          <li key={p.no}>
            <BadgeMark badge={{ kind: 'first', no: p.no }} />
            <Link to={profilePath(p.username)}>{p.username}</Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

const VERDICTS = (
  <span className="help-verdicts" aria-hidden>
    <ClassIcon cls="blunder" size={66} />
    <ClassIcon cls="brilliant" size={78} />
    <ClassIcon cls="great" size={66} />
  </span>
)

/** The round, in ms: when the pencil is on the line, when Cassie is filled in, her blink, and when she's rubbed out. As in
 *  index.css (help-pencil). */
const ROUND = { from: 450, to: 4050, fill: 4200, blink: 6400, open: 6560, out: 8400 }
const LINE = 228

/**
 * A sheet of paper, and a pencil drawing Cassie on it: her outline, then she fills in and opens her eyes. The sheet runs on
 * under the card's foot. The pencil's own animation keeps the time; the line follows it 25 times a second, and only while
 * it's drawing: as a CSS animation Firefox worked it out again every frame, and the whole page stuttered.
 */
function DesignArt() {
  const art = useRef<SVGGElement>(null)
  const pencil = useRef<SVGGElement>(null)
  useLayoutEffect(() => {
    const g = art.current
    const clock = pencil.current?.getAnimations?.()[0]
    if (!g || !clock) return
    const line = g.querySelector<SVGPathElement>('.outline')!
    let last = ''
    const tick = () => {
      const t = Number(clock.currentTime ?? 0) % 9000
      const left = String(Math.round(LINE * (1 - Math.min(1, Math.max(0, (t - ROUND.from) / (ROUND.to - ROUND.from))))))
      if (left !== last) line.style.strokeDashoffset = last = left
      g.classList.toggle('blank', t < ROUND.fill)
      g.classList.toggle('shut', t > ROUND.blink && t < ROUND.open)
      g.classList.toggle('out', t > ROUND.out)
    }
    tick()
    const timer = setInterval(tick, 40)
    return () => clearInterval(timer)
  }, [])
  return (
    <svg className="help-design" viewBox="0 0 150 112" aria-hidden>
      <g transform="rotate(-8 70 70)">
        <rect className="paper" x="20" y="12" width="102" height="150" rx="12" />
        <rect className="line" x="32" y="24" width="38" height="9" rx="4.5" />
        <circle cx="87" cy="28.5" r="5" fill="#a5b9e8" />
        <circle cx="99" cy="28.5" r="5" fill="#3c6bd7" />
        <circle cx="111" cy="28.5" r="5" fill="#8b5cf6" />
        <g ref={art} className="help-drawing">
          <path className="body" d="M48 104V50H58V57H66V50H76V57H84V50H94V104Z" />
          <path className="outline" d="M48 104V50H58V57H66V50H76V57H84V50H94V104Z" />
          <g className="eyes">
            <ellipse cx="62" cy="76" rx="3.6" ry="5.2" />
            <ellipse cx="80" cy="76" rx="3.6" ry="5.2" />
          </g>
        </g>
        <g ref={pencil} className="help-pencil">
          <g transform="rotate(46) translate(0 -15)">
            <path d="M-7-44a5 5 0 0 1 5-5H2a5 5 0 0 1 5 5V0H-7Z" fill="#1b4ef5" />
            <path d="M-7-38H7V-32H-7Z" fill="#fff" />
            <path d="M-7 0H7L0 15Z" fill="#f1d9b8" />
            <path d="M-2.7 9.2H2.7L0 15Z" fill="#111" />
          </g>
        </g>
      </g>
    </svg>
  )
}

/** A heart with the coach's eyes. */
const HEART = (
  <svg className="help-heart" viewBox="0 0 120 108" aria-hidden>
    <path d="M60 104S8 72 8 38C8 18 22 6 37 6c11 0 18 6 23 14C65 12 72 6 83 6c15 0 29 12 29 32 0 34-52 66-52 66Z" />
    <ellipse cx="46" cy="44" rx="6" ry="8.5" />
    <ellipse cx="74" cy="44" rx="6" ry="8.5" />
  </svg>
)
