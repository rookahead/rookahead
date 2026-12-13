import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { NavIcon } from '../components/NavIcons'
import { PageHeader } from '../components/PageHeader'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { accountNow, ACCOUNTS_ENABLED, openAccountPage, preloadAccounts, useAccount } from '../lib/account'
import { across } from '../lib/across'
import { setHosting } from '../lib/bootcamp/hosting'
import { cleanName, createRoom } from '../lib/bootcamp/room'
import { createIdentity, loadIdentity, saveIdentity, type Identity } from '../lib/bootcamp/sealed'
import { TENT, type NavItem } from '../lib/nav'
import { loadOpeningBook, type OpeningBook } from '../lib/openings'
import { bootcampCode, navigate, usePathname } from '../lib/router'
import { createTree, ROOT_ID } from '../lib/tree'
import { NavItemIcon } from '../components/Sidebar'
import { GuestRoom } from './bootcamp/GuestRoom'
import { HostRoom } from './bootcamp/HostRoom'
import { RoomBoard, type RoomProps } from './bootcamp/parts'
import { useGuest, type GuestPhase } from './bootcamp/useGuest'
import type { HostState } from './bootcamp/useHost'

// Kept for this tab, so a refresh comes back to the same seat: a host to their bootcamp, with its people and games.
const HOST_KEY = 'rookahead.bootcamp.host'
const GUEST_KEY = 'rookahead.bootcamp.guest'
/** Your name, for next time. */
const NAME_KEY = 'rookahead.bootcamp.name'
const SAVE_MS = 300

/** `owner` is the account that started it: without it, it's over. */
type Session = { as: 'host'; me: Identity; owner: string | null; state: HostState; fresh: boolean } | { as: 'guest'; me: Identity; code: string; name: string; fresh: boolean }

const read = (store: 'sessionStorage' | 'localStorage', key: string): string | null => {
  try {
    return window[store].getItem(key)
  } catch {
    return null
  }
}

function write(store: 'sessionStorage' | 'localStorage', key: string, value: string | null) {
  try {
    if (value === null) window[store].removeItem(key)
    else window[store].setItem(key, value)
  } catch {
    // Storage blocked or full: a refresh starts again.
  }
}

/** The bootcamp this tab was in: the one at `code`, or (at plain /bootcamp) the one it was hosting. */
async function loadSession(code: string | null): Promise<Session | null> {
  try {
    const host = JSON.parse(read('sessionStorage', HOST_KEY) ?? 'null') as { identity: unknown; owner?: string; state: HostState } | null
    const me = host && (await loadIdentity(host.identity))
    if (host && me && host.state.room.people[0].id === me.id && host.state.games.length && (!code || code === me.id)) return { as: 'host', me, owner: host.owner ?? null, state: host.state, fresh: false }
    const guest = JSON.parse(read('sessionStorage', GUEST_KEY) ?? 'null') as { identity: unknown; code: string; name: string } | null
    const them = guest && code === guest.code && (await loadIdentity(guest.identity))
    if (guest && them) return { as: 'guest', me: them, code: guest.code, name: cleanName(guest.name), fresh: false }
  } catch {
    // Not one of ours: start afresh.
  }
  return null
}

const START = createTree()
const nothing = { engineOn: false }

/** Before and after a bootcamp: a board at rest, with a card beside it and one thing to do. */
function Front({ settings, title, action, children }: Pick<RoomProps, 'settings'> & { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <main className="layout">
      <RoomBoard settings={settings} tree={START} node={START.nodes[ROOT_ID]} orientation="white" {...nothing} />
      <aside className="panel">
        <div className="an rv">
          {/* Empty, so the action stays level with the board's top: the name is the card's. */}
          <div className="an-top" />
          <div className="rv-start">{action}</div>
          <div className="an-cards">
            <section className="an-card bc-front">
              <h1>{title}</h1>
              {children}
            </section>
          </div>
          <div className="an-foot" />
        </div>
      </aside>
    </main>
  )
}

const go = (label: string, props: React.ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button className="rv-go" {...props}>
    {label}
    <NavIcon name="next" />
  </button>
)

const PHONE: Pick<NavItem, 'icon' | 'grid'> = {
  grid: 256,
  icon: 'M222.37,158.46l-47.11-21.11-.13-.06a16,16,0,0,0-15.17,1.4,8.12,8.12,0,0,0-.75.56L134.87,160c-15.42-7.49-31.34-23.29-38.83-38.51l20.78-24.71c.2-.25.39-.5.57-.77a16,16,0,0,0,1.32-15.06l0-.12L97.54,33.64a16,16,0,0,0-16.62-9.52A56.26,56.26,0,0,0,32,80c0,79.4,64.6,144,144,144a56.26,56.26,0,0,0,55.88-48.92A16,16,0,0,0,222.37,158.46Z',
}

/** Your name, then Start or Join. Joining takes no account; starting one does. */
function NameForm({ settings, code, busy, onGo }: Pick<RoomProps, 'settings'> & { code: string | null; busy: boolean; onGo: (name: string) => void }) {
  const { username, status } = useAccount()
  const [typed, setTyped] = useState<string | null>(() => read('localStorage', NAME_KEY))
  const name = typed ?? username ?? ''
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim() || busy) return
    const clean = cleanName(name)
    write('localStorage', NAME_KEY, clean)
    onGo(clean)
  }
  const signUp = !code && status === 'guest'
  const action = signUp
    ? go('Sign up', { onClick: () => openAccountPage('signup') })
    : go(code ? 'Join' : 'Start', { type: 'submit', form: 'bootcamp-name', disabled: !name.trim() || busy || (!code && status !== 'signed-in') })
  return (
    <Front settings={settings} title={code ? 'Join a bootcamp' : 'Bootcamp'} action={action}>
      <p>{code ? 'You’ll follow the moves live on the host’s board. You don’t need an account.' : 'Study together on one live board, as a coach and students or as friends.'}</p>
      {signUp ? (
        <p>
          <strong>Starting one takes a free account.</strong> Have one?{' '}
          <button className="bc-login" onClick={() => openAccountPage('login')}>
            Log in
          </button>
        </p>
      ) : (
        <form id="bootcamp-name" className="play-field" onSubmit={submit}>
          <label htmlFor="bootcamp-you">Your name</label>
          <input id="bootcamp-you" className="input" value={name} maxLength={20} autoComplete="nickname" placeholder="What should people call you?" onChange={(e) => setTyped(e.target.value)} />
        </form>
      )}
      {!code && (
        <ul className="bc-steps">
          <li>
            <NavItemIcon item={TENT} />
            Share a link. Up to 8 people can be here, including you. They don’t need an account to join.
          </li>
          <li>
            <NavItemIcon item={ROOK} />
            You have the board. Pass it to anyone so they can make the moves.
          </li>
          <li>
            <NavItemIcon item={PHONE} />
            There are no calls here, so talk on Discord or any app you like.
          </li>
        </ul>
      )}
    </Front>
  )
}

/** A plain rook: whoever has the board. */
const ROOK: Pick<NavItem, 'icon'> = { icon: 'M5 3H8V5.2H10.5V3H13.5V5.2H16V3H19V8.4L16.4 10.6V16L18.6 18.4V21H5.4V18.4L7.6 16V10.6L5 8.4Z' }

const WHY: Record<Exclude<GuestPhase, 'joining' | 'in'>, { title: string; line: string; retry?: boolean }> = {
  full: { title: 'This bootcamp is full', line: 'It already has 8 people. Try again when someone leaves.', retry: true },
  nobody: { title: 'Nobody’s hosting this bootcamp', line: 'It may have ended, or its host isn’t connected. Check the link, or try again.', retry: true },
  out: { title: 'You’ve been removed', line: 'The host removed you from this bootcamp.' },
  ended: { title: 'This bootcamp has ended', line: 'Start one of your own, or ask its host for a new link.' },
}

interface GuestProps extends RoomProps {
  session: Extract<Session, { as: 'guest' }>
  book: OpeningBook | null
  /** Try again: the same seat, if it's still there. */
  onRetry: () => void
  onLeave: () => void
}

function Guest({ session, book, onRetry, onLeave, ...room }: GuestProps) {
  const guest = useGuest(session.code, session.me, session.name)
  const { phase } = guest
  const over = phase === 'out' || phase === 'ended'
  // Just joined, the room slides in once it's here; after a refresh it's simply there.
  const here = phase === 'in' && Boolean(guest.room)
  const [entered, setEntered] = useState(!session.fresh)
  useEffect(() => {
    if (here && !entered) across('panel', 'forward', () => setEntered(true), room.active)
  }, [here, entered, room.active])
  // Nothing to come back to.
  useEffect(() => {
    if (over) write('sessionStorage', GUEST_KEY, null)
  }, [over])
  if (phase === 'in' && guest.room && entered)
    return (
      <GuestRoom
        me={session.me.id}
        room={guest.room}
        guest={guest}
        book={book}
        onLeave={() => {
          guest.leave()
          onLeave()
        }}
        {...room}
      />
    )
  if (phase === 'joining' || phase === 'in')
    return (
      <Front settings={room.settings} title="Join a bootcamp" action={go('Joining', { disabled: true })}>
        <p>{guest.online === false ? 'You’re offline. Reconnecting…' : 'Finding your seat…'}</p>
      </Front>
    )
  const why = WHY[phase]
  return (
    <Front settings={room.settings} title={why.title} action={why.retry ? go('Try again', { onClick: onRetry }) : go('Start your own', { onClick: onLeave })}>
      <p>{why.line}</p>
    </Front>
  )
}

/**
 * Bootcamp: one live board for up to eight people, by link. Its host has an account; the others don't need one. Its host's tab runs it (useHost.ts)
 * and nothing is stored. It stays mounted once opened, so a bootcamp goes on while you're on another page.
 */
export function BootcampPage(room: RoomProps) {
  const { active, settings } = room
  const path = usePathname()
  const code = active ? bootcampCode(path) : null
  const narrow = useMediaQuery('(max-width: 1140px)')
  // Undefined while this tab's own is looked up.
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [attempt, setAttempt] = useState(0)
  const [busy, setBusy] = useState(false)
  const [book, setBook] = useState<OpeningBook | null>(null)
  useEffect(() => {
    void loadOpeningBook().then(setBook, () => {})
    // Its line runs through Supabase: ready by the time you press Start.
    preloadAccounts()
  }, [])

  const [first] = useState(() => bootcampCode(path))
  useEffect(() => {
    let gone = false
    void loadSession(first).then((s) => !gone && setSession((was) => (was === undefined ? s : was)))
    return () => {
      gone = true
    }
  }, [first])

  // In one, the address is its own (opened again from the menu, say).
  const here = session ? (session.as === 'host' ? session.me.id : session.code) : null
  useEffect(() => {
    if (active && here && code !== here) navigate(`/bootcamp/${here}`, { replace: true })
  }, [active, here, code])

  // The host's is saved a moment after each change, and at once as the page goes.
  const save = useRef<{ timer: number; flush: () => void }>({ timer: 0, flush: () => {} })
  useEffect(() => {
    const flush = () => save.current.flush()
    window.addEventListener('pagehide', flush)
    return () => window.removeEventListener('pagehide', flush)
  }, [])
  const keep = useCallback((identity: unknown, owner: string | null, state: HostState) => {
    const flush = () => {
      clearTimeout(save.current.timer)
      save.current.flush = () => {}
      write('sessionStorage', HOST_KEY, JSON.stringify({ identity, owner, state }))
    }
    clearTimeout(save.current.timer)
    save.current = { timer: window.setTimeout(flush, SAVE_MS), flush }
  }, [])
  const identity = useRef<unknown>(null)
  useEffect(() => {
    if (session?.as !== 'host') return
    let gone = false
    void saveIdentity(session.me).then((saved) => {
      if (gone) return
      identity.current = saved
      if (session.fresh) keep(saved, session.owner, session.state)
    })
    return () => {
      gone = true
    }
  }, [session, keep])
  const owner = session?.as === 'host' ? session.owner : null
  const onHostChange = useCallback((state: HostState) => identity.current && keep(identity.current, owner, state), [keep, owner])
  // Logged out, or logged in as someone else, here or in another tab.
  const { status, account } = useAccount()
  const over = status === 'guest' || (status === 'signed-in' && owner !== null && account?.id !== owner)
  const hosting = session?.as === 'host'
  useEffect(() => {
    setHosting(hosting)
    return () => setHosting(false)
  }, [hosting])

  const start = async (name: string) => {
    if (!code && accountNow().status !== 'signed-in') return
    setBusy(true)
    const me = await createIdentity()
    if (code) {
      write('sessionStorage', GUEST_KEY, JSON.stringify({ identity: await saveIdentity(me), code, name }))
      setSession({ as: 'guest', me, code, name, fresh: true })
    } else across('panel', 'forward', () => setSession({ as: 'host', me, owner: accountNow().account?.id ?? null, fresh: true, state: { room: createRoom(me.id, name), games: [{ id: 1, name: 'Board 1', tree: createTree(), at: ROOT_ID, shapes: [] }], current: 1 } }))
    setBusy(false)
  }
  const leave = (key: string) => {
    clearTimeout(save.current.timer)
    save.current.flush = () => {}
    identity.current = null
    write('sessionStorage', key, null)
    // Together: with the address changed first, the bootcamp still there would change it back. (It can end while
    // you're on another page, too.)
    const gone = () => {
      setSession(null)
      if (active) navigate('/bootcamp', { replace: true })
    }
    across('panel', 'back', gone, active)
  }

  const note = !ACCOUNTS_ENABLED ? 'Bootcamp isn’t set up on this site.' : !narrow ? null : session ? 'Your bootcamp is still on. Make this window wider to see it.' : 'Bootcamp needs a computer and a wide window. Open this page in one to start or join.'
  return (
    <div className="analysis-page bootcamp-page">
      {note && (
        <>
          <PageHeader phoneOnly title="Bootcamp" back="/" phoneTitle="Bootcamp" />
          <p className="bc-note">{note}</p>
        </>
      )}
      {/* Too narrow for it, a bootcamp goes on out of sight. */}
      <div className="bc-room" hidden={Boolean(note)}>
        {ACCOUNTS_ENABLED && session === null && !narrow && <NameForm settings={settings} code={code} busy={busy} onGo={(name) => void start(name)} />}
        {session?.as === 'host' && (
          <HostRoom key={session.me.id} me={session.me} initial={session.state} book={book} fresh={session.fresh} over={over} onChange={onHostChange} onEnd={() => leave(HOST_KEY)} {...room} />
        )}
        {session?.as === 'guest' && (
          <Guest key={`${session.code} ${session.me.id} ${attempt}`} session={session} book={book} onRetry={() => setAttempt((n) => n + 1)} onLeave={() => leave(GUEST_KEY)} {...room} />
        )}
      </div>
    </div>
  )
}
