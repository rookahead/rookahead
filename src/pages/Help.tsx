import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { BadgeMark, Badges } from '../components/BadgeMark'
import { CoachFace } from '../components/CoachFace'
import { PersonFace } from '../components/Friends'
import { HelpTaskWindow } from '../components/HelpTasks'
import { InviteWindow } from '../components/InviteWindow'
import { Link } from '../components/Link'
import { PageHeader } from '../components/PageHeader'
import { TICK } from '../components/PeopleIcons'
import { TestAppSteps } from '../components/TestApp'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { accountNow } from '../lib/account'
import { startKnight } from '../lib/boardKnight'
import { ANALYST_MOVES, joinJob, refreshRoles, useJobs, type Job, type Standing } from '../lib/contribute'
import { openFeedback } from '../lib/feedback'
import { useHelpPeople, type HelpPeople } from '../lib/help'
import { inApp } from '../lib/install'
import { profilePath } from '../lib/publicProfile'
import type { Settings } from '../lib/settings'
import { logUse, sendUse } from '../lib/usage'
import '../boardKnight.css'

// Become a contributor (/help): six ways to help, each with its badge. Join one and its card counts towards it. Beside them the
// club, and the people who helped (hidden while there's nobody). On the blog's board, its knight hunting pawns in the room
// around the cards.

type Opened = 'analyst' | 'tester' | 'crew'

const JOBS: { job: Job; name: string; what: string; units: string; go: string }[] = [
  { job: 'analyst', name: 'Analyst', what: `Explain ${ANALYST_MOVES} moves`, units: 'moves', go: 'Explain a move' },
  { job: 'tester', name: 'Tester', what: 'Use our Android app', units: 'days', go: 'Get the app' },
  { job: 'bug', name: 'Bug hunter', what: 'Find a bug we fix', units: 'bug', go: 'Report a bug' },
  { job: 'designer', name: 'Designer', what: 'Send an idea we use', units: 'idea', go: 'Send an idea' },
  { job: 'crew', name: 'Crew', what: 'Bring three friends', units: 'friends', go: 'Invite a friend' },
]

export function HelpPage({ settings }: { settings: Settings }) {
  const phone = useMediaQuery('(max-width: 1140px)')
  const [open, setOpen] = useState<Opened | null>(null)
  const people = useHelpPeople()
  const { known, of, mine } = useJobs()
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
  const go = (job: Job) => {
    logUse('help', job)
    if (job === 'bug') openFeedback('bug')
    else if (job === 'designer') openFeedback('idea')
    else setOpen(job)
  }
  const close = () => {
    if (open === 'analyst') refreshRoles()
    // Not one opened while this was fading out.
    setOpen((now) => (now === open ? null : now))
  }
  const donor = Boolean(mine?.badges.some((b) => b.kind === 'supporter' || b.kind === 'first'))
  const contributor = donor || JOBS.some(({ job }) => of(job).joined)

  return (
    <div className="home-page">
      <PageHeader phoneOnly back="/" phoneTitle="Contributors" />
      <div className="help-page knight-host" ref={host}>
        {/* A phone has the page's name in its bar, and a strip of the board under it. */}
        <header className="help-title">
          {!phone && (
            <>
              <span>
                <CoachFace happy={false} moodKey="help" />
              </span>
              <h1>{contributor ? 'You’re a contributor' : 'Become a contributor'}</h1>
            </>
          )}
        </header>
        <main className="help">
          <section className="help-jobs" aria-label="Ways to help">
            {JOBS.map((j) => (
              <JobCard key={j.job} {...j} at={of(j.job)} known={known} onGo={() => go(j.job)} />
            ))}
            {/* The app doesn't ask for money. */}
            {!inApp() && <SupporterCard earned={donor} />}
          </section>
          <div className="help-side">
            <Club />
            <People people={people.people} />
            <First people={people.first} />
          </div>
        </main>
      </div>
      {open === 'tester' ? <TestAppSteps onClose={close} /> : open === 'crew' ? <InviteWindow onClose={close} /> : open && <HelpTaskWindow task="coach" settings={settings} onClose={close} />}
    </div>
  )
}

const EARNED = (
  <p className="help-earned">
    {TICK}
    Badge earned
  </p>
)

/** Join; then how far along, and the way to do some of it. */
function JobCard({ job, name, what, units, go, at, known, onGo }: (typeof JOBS)[number] & { at: Standing; known: boolean; onGo: () => void }) {
  const [state, setState] = useState<'joining' | 'failed' | null>(null)
  const join = async () => {
    setState('joining')
    setState((await joinJob(job)) ? null : 'failed')
  }
  const going = at.joined && !at.earned
  // The app's days count themselves once it's there; inside it there's nothing to get.
  const button = job !== 'tester' || (!at.at && !inApp())
  return (
    <section className="home-card help-job" aria-labelledby={`job-${job}`}>
      <h2 id={`job-${job}`}>{name}</h2>
      <small role={state === 'failed' ? 'alert' : undefined}>{state === 'failed' ? 'Couldn’t join. Try again.' : at.waits ? 'Open the app again' : going ? `${at.at} of ${at.of} ${units}` : what}</small>
      <BadgeMark badge={{ kind: job, no: null }} />
      {at.earned ? (
        EARNED
      ) : going ? (
        <div className="help-going">
          <span className="help-bar" role="progressbar" aria-label={name} aria-valuemin={0} aria-valuemax={at.of} aria-valuenow={at.at}>
            <i style={{ width: `${(100 * at.at) / at.of}%` }} />
          </span>
          {button && (
            <button className="btn accent-btn" onClick={onGo} aria-haspopup="dialog">
              {go}
            </button>
          )}
        </div>
      ) : (
        known && (
          <button className="btn line-btn" onClick={() => void join()} disabled={state === 'joining'} aria-label={`Join: ${name}`}>
            Join
          </button>
        )
      )}
    </section>
  )
}

const SupporterCard = ({ earned }: { earned: boolean }) => (
  <section className="home-card help-job" aria-labelledby="job-supporter">
    <h2 id="job-supporter">Supporter</h2>
    <small>Donate any amount</small>
    <BadgeMark badge={{ kind: 'supporter', no: null }} />
    {earned ? (
      EARNED
    ) : (
      <a className="btn line-btn" href="/donate" onClick={toDonate}>
        Donate
      </a>
    )}
  </section>
)

/** The donate page is outside the app: the press is noted before it goes, unless it's opened beside this page. */
function toDonate(e: MouseEvent<HTMLAnchorElement>) {
  logUse('help', 'donate')
  if (e.metaKey || e.ctrlKey || e.shiftKey || accountNow().status !== 'signed-in') return
  e.preventDefault()
  void sendUse().then(() => location.assign('/donate'))
}

const PERKS = ['An exclusive seat in the club', 'A Discord role and private channel', 'See new features first', 'A say in what we build next']

function Club() {
  return (
    <section className="home-card help-club" aria-labelledby="help-club">
      <header>
        <BadgeMark badge={{ kind: 'castle', no: null }} />
        <div>
          <h2 id="help-club">The Castle</h2>
          <small>For people who make it better</small>
        </div>
      </header>
      <ul className="help-perks">
        {PERKS.map((p) => (
          <li key={p}>
            {TICK}
            {p}
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Everyone with a badge for helping, and what changed when their help was used. */
function People({ people }: { people: HelpPeople['people'] }) {
  if (!people.length) return null
  return (
    <section className="home-card help-people" aria-labelledby="help-people">
      <h2 id="help-people">Contributors</h2>
      <ul>
        {people.map((p) => (
          <li key={p.username}>
            <PersonFace name={p.username} url={p.avatarUrl} />
            <div>
              <Link to={profilePath(p.username)}>{p.username}</Link>
              {p.what && <small>{p.what}</small>}
            </div>
            <Badges badges={p.badges} small />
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
