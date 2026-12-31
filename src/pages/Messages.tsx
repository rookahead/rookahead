import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { PartDialog, PersonFace, PlayOrWatch, PresenceLine, useFriendsHere } from '../components/Friends'
import { MenuButton } from '../components/GearMenu'
import { Link } from '../components/Link'
import { ChatList, MessagesGuest, NewMessageButton, SearchBox } from '../components/Messages'
import { MiniBoard } from '../components/MiniBoard'
import { NavIcon } from '../components/NavIcons'
import { PageHeader } from '../components/PageHeader'
import { BLOCK, CROSS, DOTS, MESSAGES_ICON, PERSON, Ringed, SEND, TICK } from '../components/PeopleIcons'
import { Skel } from '../components/Skeleton'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { useAccount } from '../lib/account'
import { clockTime, groupMessages, isRookahead, loadThread, MESSAGE_MAX, readChat, readNote, ROOKAHEAD, sendMessage, sentDaily, useChats, useThread, type Message, type SentGame } from '../lib/chat'
import type { MoveClass } from '../lib/classify'
import { keepDraft, suggestDraft, useDraft } from '../lib/drafts'
import { sendFeedback, useMyFeedback } from '../lib/feedback'
import { useImmersive } from '../lib/immersive'
import { exportPgn } from '../lib/pgn'
import { presenceOf, useOnLichess } from '../lib/playingNow'
import { profilePath } from '../lib/publicProfile'
import { dayDate, dayNumber, numberedDay, parsePuzzleLine, playerColor, positionAfter } from '../lib/puzzles'
import { goBack, navigate } from '../lib/router'
import { writeSession } from '../lib/session'
import type { BoardTheme, Settings } from '../lib/settings'
import { clampPly, decodeShare, fromSharedGame, moveLabel } from '../lib/share'
import { mainline } from '../lib/tree'

interface Props {
  /** Whose chat is open (/messages/<name>). */
  name: string | null
  settings: Settings
  onOpenAnalysis: () => void
}

/** Your chats, and the open one beside them; on a phone each is a screen of its own. */
export function MessagesPage({ name, settings, onOpenAnalysis }: Props) {
  const phone = useMediaQuery('(max-width: 1140px)')
  const { status } = useAccount()
  const { chats, loaded } = useChats()
  const [find, setFind] = useState('')
  // A wide screen starts on the latest chat, unless something new waits there: it's read once you open it.
  const latest = chats[0]
  const start = !phone && !name && loaded && latest && !latest.unseen ? latest.username : null
  useEffect(() => {
    if (start) navigate(`/messages/${start}`, { replace: true })
  }, [start])

  if (status === 'guest')
    return (
      <div className="home-page">
        <PageHeader phoneOnly back="/" phoneTitle="Messages" />
        <main className="profile friends-page guest">
          <section className="home-card people-card">
            <MessagesGuest />
          </section>
        </main>
      </div>
    )

  const pane = name && <ChatPane key={name.toLowerCase()} name={name} phone={phone} theme={settings.boardTheme} onOpenAnalysis={onOpenAnalysis} />
  if (phone && pane) return <main className="chat-screen">{pane}</main>

  const shown = chats.filter((c) => c.username.toLowerCase().includes(find.trim().toLowerCase()))
  const list = (
    <>
      {(chats.length > 5 || find) && <SearchBox value={find} onChange={setFind} />}
      <div className="people-scroll">
        {find && !shown.length ? <p className="people-none">No one by that name</p> : <ChatList chats={shown} loaded={loaded} open={name?.toLowerCase()} />}
      </div>
    </>
  )
  if (phone)
    return (
      <div className="home-page">
        <PageHeader phoneOnly back="/" phoneTitle="Messages">
          <NewMessageButton />
        </PageHeader>
        <main className="profile friends-page">
          <section className="home-card people-card">{list}</section>
        </main>
      </div>
    )
  return (
    <main className="messages-page">
      <section className="chat-card" aria-label="Chats">
        <header className="chat-list-head">
          <h1>Messages</h1>
          <NewMessageButton />
        </header>
        {list}
      </section>
      <section className="chat-card" aria-label={name ?? 'Chat'}>
        {pane || (
          <>
            <header className="chat-head bare">
              <LeaveButton />
            </header>
            <div className="chat-empty">{MESSAGES_ICON}{loaded && <p>{chats.length ? 'Pick a chat' : 'No messages yet'}</p>}</div>
          </>
        )}
      </section>
    </main>
  )
}

/** Out of Messages, to where you were. */
const LeaveButton = () => (
  <button className="btn line-btn round news-settings chat-leave" onClick={() => goBack('/')} aria-label="Close messages" title="Close">
    {CROSS}
  </button>
)

function ChatPane({ name, phone, theme, onOpenAnalysis }: { name: string; phone: boolean; theme: BoardTheme; onOpenAnalysis: () => void }) {
  const low = name.toLowerCase()
  const { chats, loaded: chatsLoaded } = useChats()
  const { friends, loaded: friendsLoaded } = useFriendsHere()
  const thread = useThread(name)
  const friend = friends.find((f) => f.username.toLowerCase() === low)
  const chat = chats.find((c) => c.username.toLowerCase() === low)
  const on = useOnLichess(friend ? [] : [chat?.lichess ?? null])
  const who = friend ?? chat
  const presence = friend?.presence ?? (chat?.friends ? presenceOf(chat, on) : null)
  const [blocking, setBlocking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useImmersive(phone)
  useScreenHeight(phone)

  // Open in front of you, it's read.
  const unseen = chat?.unseen ?? 0
  useEffect(() => {
    const read = () => document.visibilityState === 'visible' && unseen > 0 && void readChat(name)
    read()
    document.addEventListener('visibilitychange', read)
    return () => document.removeEventListener('visibilitychange', read)
  }, [unseen, name])

  const send = async (text: string, again?: string) => {
    setError(null)
    setError(await sendMessage(name, text, again))
  }
  const ours = isRookahead(name)
  const shownName = ours ? ROOKAHEAD : (who?.username ?? name)
  const face = (
    <>
      <PersonFace name={shownName} url={who?.avatarUrl ?? null} here={presence?.here} />
      <span className="person-text">
        <strong>{shownName}</strong>
        {presence && <PresenceLine presence={presence} />}
      </span>
    </>
  )
  return (
    <>
      <header className="chat-head">
        {phone && (
          <button className="icon-btn rp-round chat-back" onClick={() => goBack('/messages')} aria-label="Back">
            <NavIcon name="back" />
          </button>
        )}
        {ours ? (
          <span className="person-link">{face}</span>
        ) : (
          <Link to={profilePath(shownName)} className="person-link">
            {face}
          </Link>
        )}
        {friend && <PlayOrWatch friend={friend} presence={friend.presence} ringed />}
        {who && !ours && (
          <MenuButton
            className="person-btn dots"
            name="More"
            icon={<Ringed icon={DOTS} />}
            rows={[
              { label: 'View profile', icon: PERSON, onClick: () => navigate(profilePath(shownName)) },
              { label: 'Block', icon: BLOCK, onClick: () => setBlocking(true) },
            ]}
          />
        )}
        {!phone && <LeaveButton />}
      </header>
      <Lines name={name} thread={thread} theme={theme} onAgain={(m) => void send(m.text, m.key)} onOpenAnalysis={onOpenAnalysis} />
      {error && (
        <p className="form-error chat-error" role="alert">
          {error}
        </p>
      )}
      {ours ? (
        <WriteToUs last={thread.messages.at(-1)} />
      ) : friend || !(friendsLoaded && chatsLoaded) ? (
        <Composer name={low} focus={!phone} onSend={(t) => void send(t)} />
      ) : (
        <p className="chat-closed">You can only message friends.</p>
      )}
      {blocking && <PartDialog kind="block" name={shownName} onDone={() => navigate('/messages', { replace: true })} onClose={() => setBlocking(false)} />}
    </>
  )
}

/** As tall as the screen the keyboard leaves. */
function useScreenHeight(on: boolean) {
  useEffect(() => {
    const view = window.visualViewport
    if (!on || !view) return
    const root = document.documentElement
    const fit = () => {
      root.style.setProperty('--screen-h', `${Math.round(view.height)}px`)
      window.scrollTo(0, 0)
    }
    fit()
    view.addEventListener('resize', fit)
    return () => {
      view.removeEventListener('resize', fit)
      root.style.removeProperty('--screen-h')
    }
  }, [on])
}

/** This near the foot counts as reading the latest: a new message keeps it in view. */
const NEAR = 80

function Lines({ name, thread, theme, onAgain, onOpenAnalysis }: { name: string; thread: ReturnType<typeof useThread>; theme: BoardTheme; onAgain: (m: Message) => void; onOpenAnalysis: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const atFoot = useRef(true)
  const asking = useRef(false)
  const all = [...thread.messages, ...thread.pending]
  const first = all[0]?.key
  const lastMine = all.at(-1)?.mine
  const was = useRef({ first, height: 0 })

  // Earlier ones came in above: what you were reading stays where it was. Otherwise the latest stays in view.
  useLayoutEffect(() => {
    const el = box.current!
    const earlier = was.current.first && first !== was.current.first && !atFoot.current
    if (earlier) el.scrollTop += el.scrollHeight - was.current.height
    else if (atFoot.current) el.scrollTop = el.scrollHeight
    was.current = { first, height: el.scrollHeight }
  }, [first, all.length])
  // Yours: to it, from wherever you were.
  useLayoutEffect(() => {
    if (thread.pending.length && lastMine) box.current!.scrollTop = box.current!.scrollHeight
  }, [thread.pending.length, lastMine])
  // The box changing height (the keyboard, a longer draft), or a game's board arriving, keeps the foot too.
  useEffect(() => {
    const el = box.current!
    const sizes = new ResizeObserver(() => {
      if (atFoot.current) el.scrollTop = el.scrollHeight
    })
    sizes.observe(el)
    sizes.observe(el.firstElementChild!)
    return () => sizes.disconnect()
  }, [])
  const onScroll = () => {
    const el = box.current!
    atFoot.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR
    if (el.scrollTop > 200 || !thread.more || asking.current) return
    asking.current = true
    void loadThread(name, true).finally(() => (asking.current = false))
  }

  return (
    <div className="chat-lines" ref={box} onScroll={onScroll} tabIndex={0} role="log" aria-label={`Messages with ${name}`}>
      <div>
        {!thread.loaded && !all.length ? (
          thread.failed ? (
            <p className="people-none">
              The messages didn’t load.{' '}
              <button className="link-btn" onClick={() => void loadThread(name)}>
                Try again
              </button>
            </p>
          ) : (
            <>
              <Skel w="46%" h="40px" className="chat-skel" />
              <Skel w="34%" h="40px" className="chat-skel me" />
            </>
          )
        ) : (
          groupMessages(all).map((g) => (
            <section key={g.items[0].key} className={`chat-group ${g.mine ? 'me' : ''}`}>
              {g.day && <h3>{g.day}</h3>}
              {g.items.map((m) =>
                m.game ? (
                  <GameCard key={m.key} game={m.game} theme={theme} onOpenAnalysis={onOpenAnalysis} />
                ) : isRookahead(name) ? (
                  <Note key={m.key} body={m.text} />
                ) : dailyCame(m.text) && m.state !== 'failed' ? (
                  <DailyCard key={m.key} no={dailyCame(m.text)!} mine={m.mine} theme={theme} />
                ) : (
                  <p key={m.key} className={m.state ?? ''}>
                    {m.text}
                  </p>
                ),
              )}
              {g.items.some((m) => m.state === 'failed') ? (
                <span className="chat-failed">
                  Not sent
                  <button className="link-btn" onClick={() => g.items.filter((m) => m.state === 'failed').forEach(onAgain)}>
                    Try again
                  </button>
                </span>
              ) : (
                <time>{clockTime(g.at)}</time>
              )}
            </section>
          ))
        )}
      </div>
    </div>
  )
}

/** A message from Rookahead: its heading, paragraphs, links and buttons. */
function Note({ body }: { body: string }) {
  const link = (label: string, to: string, className?: string, key?: number) =>
    to.startsWith('/') ? (
      <Link key={key} to={to} className={className}>
        {label}
      </Link>
    ) : (
      <a key={key} href={to} className={className} target="_blank" rel="noopener noreferrer">
        {label}
      </a>
    )
  return (
    <div className="chat-note">
      {readNote(body).map((b, i) =>
        b.kind === 'title' ? (
          <h4 key={i}>{b.text}</h4>
        ) : b.kind === 'answer' ? null : b.kind === 'button' ? (
          link(b.label, b.to, 'btn small accent-btn', i)
        ) : (
          <div key={i}>{b.parts.map((p, j) => (typeof p === 'string' ? p : link(p.label, p.to, undefined, j)))}</div>
        ),
      )}
    </div>
  )
}

/**
 * Under Rookahead's messages: the answer its latest one asks for, and a box for anything else. Both go to us as feedback,
 * and the bell has our answer.
 */
function WriteToUs({ last }: { last?: Message }) {
  const { items } = useMyFeedback()
  const [writing, setWriting] = useState(false)
  const [sending, setSending] = useState(false)
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null)
  const note = last ? readNote(last.text) : []
  const answer = note.find((b) => b.kind === 'answer')?.label
  // Which message it answers, for us to read.
  const title = note.find((b) => b.kind === 'title')?.text
  const words = answer && (title ? `${answer} (${title})` : answer)
  const answered = Boolean(last && items.some((f) => f.what === words && f.at > last.at))

  const send = async (text: string, typed: boolean) => {
    setSending(true)
    setSaid(null)
    const problem = await sendFeedback({ kind: 'idea', what: text, steps: '', expected: '', place: '' }, [])
    setSending(false)
    // Not gone: back in the box, to send again.
    if (problem && typed) suggestDraft(ROOKAHEAD, text)
    if (!problem) setWriting(false)
    setSaid(problem ? { ok: false, text: problem } : { ok: true, text: typed ? 'Thanks, we got it! You’ll hear back in the bell.' : 'Thanks, we got it!' })
  }
  return (
    <>
      {said && (
        <p className={said.ok ? 'chat-thanks' : 'form-error chat-error'} role={said.ok ? 'status' : 'alert'}>
          {said.text}
        </p>
      )}
      {writing ? (
        <Composer name={ROOKAHEAD} focus words="Write to us" onSend={(t) => void send(t, true)} />
      ) : (
        <div className="chat-answers">
          {words && !answered && (
            <button className="btn line-btn" disabled={sending} onClick={() => void send(words, false)}>
              {TICK}
              {answer}
            </button>
          )}
          <button
            className="btn line-btn"
            onClick={() => {
              setSaid(null)
              setWriting(true)
            }}
          >
            Write to us
          </button>
        </div>
      )}
    </>
  )
}

function Composer({ name, focus, words = 'Message', onSend }: { name: string; focus: boolean; /** In the empty box. */ words?: string; onSend: (text: string) => void }) {
  const text = useDraft(name)
  const box = useRef<HTMLTextAreaElement>(null)
  const write = (t: string) => keepDraft(name, t)
  // As tall as what's in it, up to its max-height.
  useLayoutEffect(() => {
    const el = box.current!
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight + 2}px`
  }, [text])
  useEffect(() => {
    if (focus) box.current?.focus({ preventScroll: true })
  }, [focus])
  const send = () => {
    if (!text.trim()) return
    onSend(text)
    write('')
    // The keyboard stays up for the next one.
    box.current?.focus({ preventScroll: true })
  }
  return (
    <form
      className="chat-form"
      onSubmit={(e) => {
        e.preventDefault()
        send()
      }}
    >
      <textarea
        ref={box}
        className="input"
        rows={1}
        value={text}
        maxLength={MESSAGE_MAX}
        placeholder={words}
        aria-label={words}
        onChange={(e) => write(e.target.value)}
        onKeyDown={(e) => {
          // A keyboard's Enter sends, Shift+Enter starts a line; a touch one's starts a line, its button sends.
          if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing || matchMedia('(pointer: coarse)').matches) return
          e.preventDefault()
          send()
        }}
      />
      <button className="online-chat-send" disabled={!text.trim()} aria-label="Send" onPointerDown={(e) => e.preventDefault()}>
        {SEND}
      </button>
    </form>
  )
}

type Opened = { fen: string; orientation: 'white' | 'black'; lastMove?: [string, string]; grade?: MoveClass; line: string; open: () => void }

/** Reads a game a friend sent (or you did): the position it's about, and how to open it there, with its review when it had one. */
async function openSent(g: SentGame): Promise<Opened | string> {
  const shared = await decodeShare(g.token)
  if ('error' in shared) return shared.error === 'newer-version' ? 'This game was sent from a newer Rookahead. Reload to open it.' : 'This game couldn’t be read.'
  const { tree, headers, orientation, evals, classes } = fromSharedGame(shared)
  const moves = mainline(tree)
  const ply = clampPly(g.ply, moves.length - 1)
  const node = moves[ply ?? moves.length - 1]
  const result = headers.Result && headers.Result !== '*' ? headers.Result.replace('1/2-1/2', '½–½').replace('-', '–') : ''
  return {
    fen: node.fen,
    orientation,
    lastMove: node.uci ? [node.uci.slice(0, 2), node.uci.slice(2, 4)] : undefined,
    grade: ply ? classes?.[node.id] : undefined,
    line: ply && node.san ? moveLabel(ply, node.san) : result,
    open: () => writeSession({ pgn: exportPgn(moves, headers, { clocks: false }), orientation, currentPly: ply ?? 0, evals, classes: shared.review?.classes }),
  }
}

/** The daily puzzle a message sends, once its day has come. */
const dailyCame = (body: string) => {
  const no = sentDaily(body)
  return no && numberedDay(no) <= dayNumber(new Date()) ? no : null
}

/** A daily puzzle a friend sent (or you did): its position, what to do, and the way to it. */
function DailyCard({ no, mine, theme }: { no: number; mine: boolean; theme: BoardTheme }) {
  const [it, setIt] = useState<{ fen: string; orientation: 'white' | 'black'; task: string } | null>(null)
  useEffect(() => {
    let live = true
    void Promise.all([import('../lib/puzzleData'), import('../lib/dailyStories')])
      .then(async ([{ dailyLine }, { dailyTask }]) => {
        const p = parsePuzzleLine(await dailyLine(dayDate(numberedDay(no))))
        if (live && p) setIt({ fen: positionAfter(p, p.moves.slice(0, 1)).fen(), orientation: playerColor(p), task: dailyTask(p).replace(/\.$/, '') })
      })
      // Offline: the way to it is still there.
      .catch(() => {})
    return () => {
      live = false
    }
  }, [no])
  return (
    <div className="chat-game">
      <div className="chat-game-board">{it && <MiniBoard fen={it.fen} orientation={it.orientation} theme={theme} label={`Daily puzzle #${no}`} />}</div>
      <strong>Daily puzzle #{no}</strong>
      <small>{it?.task ?? '\u00a0'}</small>
      <Link className="btn" to={`/daily/${no}`}>
        {mine ? 'Open' : 'Solve'}
      </Link>
    </div>
  )
}

function GameCard({ game, theme, onOpenAnalysis }: { game: SentGame; theme: BoardTheme; onOpenAnalysis: () => void }) {
  const [it, setIt] = useState<Opened | string | null>(null)
  useEffect(() => {
    let live = true
    openSent(game).then(
      (o) => live && setIt(o),
      () => live && setIt('This game couldn’t be read.'),
    )
    return () => {
      live = false
    }
    // The same game each time the chat is asked for again.
  }, [game.token, game.ply])
  const ready = it !== null && typeof it !== 'string'
  return (
    <div className="chat-game">
      <div className="chat-game-board">{ready && <MiniBoard fen={it.fen} orientation={it.orientation} theme={theme} lastMove={it.lastMove} grade={it.grade} label={game.title} />}</div>
      <strong>{game.title || 'A game'}</strong>
      <small>{ready ? it.line : typeof it === 'string' ? it : ' '}</small>
      {game.note && <q>{game.note}</q>}
      <button
        className="btn"
        disabled={!ready}
        onClick={() => {
          if (!ready) return
          it.open()
          onOpenAnalysis()
        }}
      >
        Review
      </button>
    </div>
  )
}
