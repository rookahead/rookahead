import type { Key } from '@lichess-org/chessground/types'
import { Chess, DEFAULT_POSITION } from 'chess.js'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Board } from '../../components/Board'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { Sheet } from '../../components/Sheet'
import { Link } from '../../components/Link'
import { MoveList } from '../../components/MoveList'
import { MoveStrip } from '../../components/MoveStrip'
import { NavIcon, SolidIcon } from '../../components/NavIcons'
import type { Tool } from '../../components/ToolFan'
import { PlayerBar } from '../../components/PlayerBar'
import { ShareDialog } from '../../components/ShareDialog'
import { AvatarFace } from '../../components/UserCard'
import { Face } from '../../components/DefaultFace'
import { useMoveSounds } from '../../hooks/useMoveSounds'
import { useLowTimeNudge } from '../../hooks/useLowTime'
import { LEFT_ALONE_MS, useAwake } from '../../lib/awake'
import { lowTimeMs, timeText } from '../../lib/clock'
import { playSound } from '../../lib/sound'
import { useAccount } from '../../lib/account'
import { logUse } from '../../lib/usage'
import { formatClockFace } from '../../lib/clocks'
import { endMarks } from '../../lib/gameEnd'
import { actOn, did, FIRST_MOVE_MS, followFriendGame, friendEndText, friendPgn, saveFriendGame, sendFriendMove, watchFriendGame, type FriendGame } from '../../lib/friendGame'
import { profilePath } from '../../lib/publicProfile'
import {
  abort,
  acceptChallenge,
  answerDraw,
  challenge,
  chatHistory,
  CHAT_MAX,
  claimVictory,
  clockNow,
  declineChallenge,
  endParts,
  endText,
  firstMoveMs,
  followGame,
  gamePgn,
  holdEvents,
  LIVE_STATUSES,
  NEW_ACCOUNT_DAYS,
  onlineHeaders,
  playerFacts,
  ratingAfter,
  resign,
  saveLiveOnline,
  sendChat,
  sendMove,
  sideToMove,
  speedOf,
  usageTag,
  type ChatLine,
  type OnlineGame as Game,
  type PlayerFacts,
  type OnlineState,
  type Side,
  type IncomingChallenge,
  type StartedGame,
  watchEvents,
} from '../../lib/lichessPlay'
import { lichessNow } from '../../lib/lichessAuth'
import { materialState } from '../../lib/material'
import { importGames } from '../../lib/myGames'
import { lichessGameUrl } from '../../lib/lichess'
import { loadOpeningBook, openingOf, type OpeningBook } from '../../lib/openings'
import type { Settings } from '../../lib/settings'
import { storesReplaced } from '../../lib/syncBus'
import { goBack, navigate } from '../../lib/router'
import { ResultMark } from '../../components/ResultMark'
import { PieceMorph } from '../../components/PieceMorph'
import { RookLogo } from '../../components/RookLogo'
import { StackedWordmark } from '../../components/Wordmark'
import { encodeShare, toSharedGame } from '../../lib/share'
import { SPEED_LABEL } from '../../lib/speed'
import { addLine, createTree, mainline, mainlineToPgn, ROOT_ID } from '../../lib/tree'
import { PostButton } from '../../components/PostButton'
import { AnalyseButton, BackButton, boardTools, FocusPlayers, MainAction, MoveSteps, OverActions, QuietAction, ResultCard, RoundButton, signed, useFocus, VsCard } from './parts'

const other = (c: Side): Side => (c === 'white' ? 'black' : 'white')
/** A dropped connection is tried again after this long. */
const RETRY_MS = 2000
/** Lichess sends a keep-alive every 7 seconds: this long without a word, the connection is opened again. */
const QUIET_MS = 11000
/** Lichess shows a move it took on the game's connection at once: this long without it, the connection is dead. */
const CONFIRM_MS = 2500

interface Props {
  started: StartedGame
  /** It just started here (not a reload coming back to it): the players are shown face to face first. */
  fresh: boolean
  settings: Settings
  phone: boolean
  /** Play is the page showing: the arrow keys step through the moves. */
  active: boolean
  /** The gear with the game's tools (Play's `menu`). */
  menu: (tools: Tool[]) => ReactNode
  /** The finished game's PGN, for the review. */
  onReview: (pgn: string, color: Side) => void
  /** The finished game's PGN, for the Analysis board. */
  onAnalyse: (pgn: string, color: Side) => void
  /** Look for another game at the same time control; for a friend's, back to setting one up. */
  onAgain: () => void
  /** A new game of yours started (a rematch): play it. */
  onStarted: (game: StartedGame) => void
  /** Back to choosing a game. */
  onDone: () => void
  /** The game ended (or is gone from Lichess): nothing left to come back to. */
  onOver: () => void
  /** The time the next game is looked for at ("10+0"). */
  nextClock: string
}

type GameTab = 'moves' | 'chat' | 'info'
const GAME_TABS: { id: GameTab; label: string }[] = [
  { id: 'moves', label: 'Moves' },
  { id: 'chat', label: 'Chat' },
  { id: 'info', label: 'Info' },
]
/** How long a new game's face-to-face lasts, ms (index.css times its parts to it). */
const INTRO_MS = 1900
const NO_SHAPES: { orig: Key; dest?: Key; brush: string }[] = []

/** What this page asks of whoever keeps the game. */
const LICHESS = {
  follow: followGame,
  move: (id: string, uci: string, _moves: string[]) => sendMove(id, uci),
  resign,
  abort,
  answerDraw,
}
const OURS: typeof LICHESS = {
  follow: followFriendGame,
  move: sendFriendMove,
  resign: (id) => did(id, 'resign'),
  abort: (id) => did(id, 'abort'),
  answerDraw: (id, yes) => did(id, yes ? 'draw' : 'nodraw'),
}

/**
 * A game against a real player, shown on Rookahead's board: one on Lichess with your account (Board API), or a friend's,
 * played here (friendGame.ts). They keep the moves and the clocks; this page follows them, sends your moves, and has no
 * engine in it (outside help is against Lichess's rules). A friend's game has no chat, no ratings and nothing of Lichess.
 */
export function OnlineGameView({ started, fresh, settings, phone, active, menu, onReview, onAnalyse, onAgain, onStarted, onDone, onOver, nextClock }: Props) {
  const [game, setGame] = useState<Game | null>(null)
  const [state, setState] = useState<OnlineState | null>(null)
  const [gone, setGone] = useState<{ claimAt: number } | null>(null)
  // Your move, sent and waiting for Lichess to confirm it (it shows at once), and how many moves there were then.
  // `problem`: sending it went wrong, which doesn't say Lichess hasn't got it (its answer can be lost on the way),
  // so the move stays on the board until the game has been read again and shows which it is.
  const [sent, setSent] = useState<{ uci: string; after: number; problem?: string } | null>(null)
  const sentNow = useRef(sent)
  useEffect(() => {
    sentNow.current = sent
  })
  const [notice, setNotice] = useState<string | null>(null)
  const [confirming, setConfirming] = useState<'resign' | 'abort' | 'draw' | null>(null)
  const [reviewing, setReviewing] = useState(false)
  // Whose account card is open.
  const [card, setCard] = useState<Side | null>(null)
  const [sharing, setSharing] = useState(false)
  const { focused, toggleFocus } = useFocus(active, phone)
  const [now, setNow] = useState(Date.now)
  const you = started.color
  const ours = Boolean(started.ours)
  const host = ours ? OURS : LICHESS

  // Desktop's pages beside the board: the game's moves, its chat and its facts.
  const [sub, setSub] = useState<GameTab>('moves')
  // A phone has no room for the tabs: the chat and the game's facts open in a sheet from the foot.
  const [phoneSheet, setPhoneSheet] = useState<'chat' | 'info' | null>(null)
  // The players' chat: what was said before the connection opened, then each line as it comes. Lines from your
  // opponent while the chat isn't showing are counted on its tab.
  const [chat, setChat] = useState<ChatLine[]>([])
  const [unread, setUnread] = useState(0)
  const reading = phone ? phoneSheet === 'chat' : sub === 'chat'
  const readingNow = useRef(reading)
  useEffect(() => {
    readingNow.current = reading
    if (reading) setUnread(0)
  }, [reading])
  const yourName = useRef('')
  // How long each move took (by ply), worked out from Lichess's clocks as each move arrives: Lichess doesn't send
  // them for earlier moves, so after a reload only the moves from then on have a time.
  const [spentByPly, setSpentByPly] = useState<Record<number, number>>({})
  const clockSeen = useRef<{ plies: number; left: Record<Side, number>; increment: number } | null>(null)
  const noteClocks = (s: OnlineState, increment: number) => {
    const was = clockSeen.current
    const left = { white: s.wtime, black: s.btime }
    const ply = s.moves.length
    // Lichess starts the clocks after each side's first move.
    if (was && ply === was.plies + 1 && ply > 2) {
      const mover: Side = ply % 2 === 1 ? 'white' : 'black'
      const took = Math.max(0, (was.left[mover] - left[mover] + increment) / 1000)
      setSpentByPly((p) => ({ ...p, [ply]: Math.round(took * 10) / 10 }))
    }
    clockSeen.current = { plies: ply, left, increment }
  }

  const say = (text: string) => {
    setNotice(text)
    setTimeout(() => setNotice((n) => (n === text ? null : n)), 3000)
  }

  // Follow the game; a dropped connection reconnects while the game is on. A connection can also die without
  // closing (Lichess drops it when the game is opened elsewhere, a network blip): one that's gone quiet for a
  // while, that hasn't shown a move Lichess took, or that just missed a move Lichess turned down, is dropped
  // and opened again, which brings the game back up to date. So is one that slept through the page being
  // hidden or the network changing.
  // Since when the connection has been down (null: up); a quick reopen doesn't flash a message.
  const [downSince, setDownSince] = useState<number | null>(null)
  const resync = useRef<() => void>(() => {})
  // How many moves the connection has shown.
  const heard = useRef(0)
  useEffect(() => {
    const ctrl = new AbortController()
    let over = false
    let lastHeard = Date.now()
    let current: AbortController | null = null
    // Tries in a row that brought no game.
    let failed = 0
    resync.current = () => current?.abort()
    const check = () => {
      if (!over && Date.now() - lastHeard > QUIET_MS) current?.abort()
    }
    const watchdog = setInterval(check, 2000)
    // Back on the page (a phone's browser stops a hidden page, and its connection dies unnoticed): look at once.
    const woke = () => document.visibilityState === 'visible' && check()
    // The network came back or changed: the old connection is gone with it.
    const online = () => current?.abort()
    document.addEventListener('visibilitychange', woke)
    window.addEventListener('pageshow', woke)
    window.addEventListener('online', online)
    void (async () => {
      while (!ctrl.signal.aborted && !over) {
        current = new AbortController()
        const stop = () => current?.abort()
        ctrl.signal.addEventListener('abort', stop)
        lastHeard = Date.now()
        const status = await host.follow(
          started.id,
          {
            onGame: (g) => {
              failed = 0
              heard.current = g.state.moves.length
              yourName.current = g[you].name.toLowerCase()
              noteClocks(g.state, g.increment)
              if (!ours) void chatHistory(started.id).then((lines) => lines && setChat(lines))
              setGame(g)
              setState(g.state)
              setDownSince(null)
              // A move that went wrong on the way, and the game read again doesn't have it: it comes off the board.
              const p = sentNow.current
              if (p?.problem && g.state.moves.length <= p.after) {
                setSent(null)
                say(`${ours ? 'That move didn’t go through' : 'Lichess didn’t take that move'} (${p.problem}). Try again.`)
              }
              over = !LIVE_STATUSES.has(g.state.status)
            },
            onState: (s) => {
              noteClocks(s, clockSeen.current?.increment ?? 0)
              heard.current = s.moves.length
              setState(s)
              over = !LIVE_STATUSES.has(s.status)
            },
            onGone: (seconds) => setGone(seconds === null ? null : { claimAt: Date.now() + seconds * 1000 }),
            onChat: (l) => {
              setChat((was) => [...was, l])
              if (!readingNow.current && l.user.toLowerCase() !== yourName.current && l.user !== 'lichess') {
                setUnread((n) => n + 1)
              }
            },
            onAlive: () => {
              lastHeard = Date.now()
            },
          },
          current.signal,
        ).catch(() => 0)
        ctrl.signal.removeEventListener('abort', stop)
        if (status === 404 || status === 401) {
          setNotice(status === 404 ? (ours ? 'This game is gone.' : 'This game isn’t on Lichess any more.') : 'Your Lichess connection ended.')
          saveLiveOnline(null)
          return
        }
        if (!over && !ctrl.signal.aborted) {
          setDownSince((d) => d ?? Date.now())
          // A connection that was working is opened again at once; one that won't open is given a moment.
          await new Promise((r) => setTimeout(r, failed++ ? RETRY_MS : 300))
        }
      }
    })()
    return () => {
      clearInterval(watchdog)
      document.removeEventListener('visibilitychange', woke)
      window.removeEventListener('pageshow', woke)
      window.removeEventListener('online', online)
      ctrl.abort()
    }
  }, [started.id])

  const live = Boolean(state && LIVE_STATUSES.has(state.status))
  const over = Boolean(state && !live)
  const pace = !live || !game ? undefined : game.initial || game.increment ? { base: game.initial / 1000, increment: game.increment / 1000 } : null
  // Cut off from Lichess, nothing here says when the game ends.
  useAwake(active && !over, downSince ? LEFT_ALONE_MS : undefined)
  // The game ending while you watched it (not one that was already over when the page opened) closes with a clank.
  const seenLive = useRef(false)
  if (live) seenLive.current = true
  useEffect(() => {
    if (!over) return
    saveLiveOnline(null)
    onOver()
    if (seenLive.current) playSound('gameover', settings.soundVolume)
    // Only the game ending plays it, not a change of volume afterwards.
  }, [over, onOver])
  // And it's counted, once, in the usage log.
  const counted = useRef(false)
  useEffect(() => {
    if (!over || !seenLive.current || counted.current) return
    counted.current = true
    const tag = usageTag(state!, you, Boolean(game?.rated))
    if (tag) logUse('online_game', ours ? tag.replace('casual', 'friend') : tag)
  }, [over, state, you, game])
  // Over: it's a Lichess game now, so fetch your Lichess games again and it shows in My games straight away
  // (a moment first, for Lichess to file it).
  const lichessUser = (settings.lichessUser || lichessNow()?.username || '').trim()
  useEffect(() => {
    if (!over || !lichessUser || ours) return
    const t = setTimeout(() => void importGames('lichess', lichessUser).then(() => storesReplaced(['games']), () => {}), 1500)
    return () => clearTimeout(t)
  }, [over, lichessUser, ours])
  // A friend's, once it's over, is kept in My games, and followed on for a rematch: the same two, colours swapped.
  const [ended, setEnded] = useState<FriendGame | null>(null)
  const [savedKey, setSavedKey] = useState<string | null>(null)
  useEffect(() => {
    if (!over || !ours) return
    const ctrl = new AbortController()
    let went = false
    void watchFriendGame(
      started.id,
      (g) => {
        setEnded(g)
        setSavedKey((k) => k ?? saveFriendGame(g, you))
        if (g.next && !went) {
          went = true
          onStarted({ id: g.next, color: other(you), ours: true })
        }
      },
      ctrl.signal,
    )
    return () => ctrl.abort()
  }, [over, ours, started.id, you, onStarted])

  // Lichess's moves, plus yours while it's on its way: once Lichess has more moves than when you sent it, it has
  // yours (and maybe already the reply).
  const confirmed = useMemo(() => state?.moves ?? [], [state])
  if (sent && (confirmed.length > sent.after || (state && !LIVE_STATUSES.has(state.status)))) setSent(null)
  const pending = sent?.uci ?? null
  const moves = useMemo(() => (pending ? [...confirmed, pending] : confirmed), [confirmed, pending])
  const { tree, line } = useMemo(() => {
    const t = addLine(createTree(DEFAULT_POSITION), ROOT_ID, moves).tree
    return { tree: t, line: mainline(t) }
  }, [moves])
  const lastPly = line.length - 1
  const times = useMemo(() => {
    const out: Record<string, number> = {}
    for (const [ply, took] of Object.entries(spentByPly)) if (line[Number(ply)]) out[line[Number(ply)].id] = took
    return Object.keys(out).length ? out : undefined
  }, [spentByPly, line])

  // Looking back through the game: the ply on show, or null for the live position. A new move returns to live.
  const [viewPly, setViewPly] = useState<number | null>(null)
  const [seen, setSeen] = useState(moves.length)
  if (seen !== moves.length) {
    setSeen(moves.length)
    setViewPly(null)
  }
  const shownPly = viewPly ?? lastPly
  const shown = line[shownPly]
  const showPly = useCallback((ply: number) => setViewPly(ply >= lastPly ? null : Math.max(0, ply)), [lastPly])
  const [flipped, setFlipped] = useState(false)
  const orientation = flipped ? other(you) : you
  const turn = sideToMove(moves)
  const yourTurn = live && turn === you && !pending

  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select, dialog[open]') || e.metaKey || e.ctrlKey || e.altKey) return
      const actions: Record<string, () => void> = {
        ArrowLeft: () => showPly(shownPly - 1),
        ArrowRight: () => showPly(shownPly + 1),
        ArrowUp: () => showPly(0),
        ArrowDown: () => showPly(lastPly),
        f: () => setFlipped((f) => !f),
        // Esc closes a player's card first (PlayerCard hears it), then leaves Focus.
        ...(focused && !card ? { Escape: toggleFocus } : {}),
      }
      const action = actions[e.key]
      if (action) {
        e.preventDefault()
        action()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active, showPly, shownPly, lastPly, focused, card])

  // Another browser tab in front while it's your move: this tab's title flashes "Your move" and their last move,
  // so you notice from the tab bar. The page's own title comes back when you return, or when you've moved.
  const theirLast = line[lastPly]?.san
  useEffect(() => {
    if (!yourTurn) return
    let saved: string | null = null
    let timer = 0
    const sync = () => {
      clearInterval(timer)
      if (document.visibilityState === 'hidden') {
        saved ??= document.title
        const flash = `● Your move${theirLast ? ` · they played ${theirLast}` : ''}`
        let on = true
        const show = () => {
          document.title = on ? flash : saved!
          on = !on
        }
        show()
        timer = window.setInterval(show, 1000)
      } else if (saved !== null) {
        document.title = saved
        saved = null
      }
    }
    sync()
    document.addEventListener('visibilitychange', sync)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', sync)
      if (saved !== null) document.title = saved
    }
  }, [yourTurn, theirLast])

  // Clocks tick between Lichess's updates.
  useEffect(() => {
    if (!live) return
    const id = setInterval(() => setNow(Date.now()), 200)
    return () => clearInterval(id)
  }, [live])


  const onMove = (move: { from: string; to: string; promotion?: string }) => {
    if (!yourTurn) return
    const uci = move.from + move.to + (move.promotion ?? '')
    if (!new Chess(line[lastPly].fen).moves({ verbose: true }).some((m) => m.lan === uci)) return
    const after = confirmed.length
    setSent({ uci, after })
    void host.move(started.id, uci, confirmed).then((problem) => {
      if (!problem) {
        // Lichess has the move, so the connection should show it: if it doesn't, it's dead, and your opponent's
        // reply would never arrive on it.
        setTimeout(() => heard.current <= after && resync.current(), CONFIRM_MS)
        return
      }
      // The move stays where it is, and the board shut, until the game read again says whether Lichess has it:
      // taking it back now would invite a second move while the first one stands.
      setSent((p) => (p?.uci === uci && p.after === after ? { ...p, problem } : p))
      resync.current()
    })
  }

  const [book, setBook] = useState<OpeningBook | null>(null)
  useEffect(() => {
    void loadOpeningBook().then(setBook)
  }, [])
  const opening = useMemo(() => (book ? openingOf(book, line.slice(0, shownPly + 1)) : undefined), [book, line, shownPly])

  // The end gets its own sound (above), not the review's chime on the last move.
  useMoveSounds(tree, shown, settings.soundVolume, false)

  // A rated game's effect on your rating, once Lichess has filed the game.
  const [afterRating, setAfterRating] = useState<{ rating: number; diff: number } | null>(null)
  const ratedGame = Boolean(game?.rated)
  useEffect(() => {
    if (!over || !ratedGame) return
    const t = setTimeout(() => void ratingAfter(started.id, you).then(setAfterRating), 1500)
    return () => clearTimeout(t)
  }, [over, ratedGame, started.id, you])

  // Both players' Lichess accounts, to spot a brand-new (or flagged) opponent: tap a name for the card.
  const [factsBy, setFactsBy] = useState<Partial<Record<Side, PlayerFacts>>>({})
  const whiteName = game?.white.name
  const blackName = game?.black.name
  const speed = game ? speedOf(game.initial, game.increment) : null
  useEffect(() => {
    if (!speed || ours) return
    let alive = true
    for (const [side, name] of [['white', whiteName], ['black', blackName]] as const) {
      if (name) void playerFacts(name, speed).then((f) => alive && f && setFactsBy((was) => ({ ...was, [side]: f })))
    }
    return () => {
      alive = false
    }
  }, [whiteName, blackName, speed, ours])
  const daysOld = (f?: PlayerFacts) => (f?.createdAt ? Math.floor((now - f.createdAt) / 86400000) : null)
  const theirs = factsBy[other(you)]
  const theirAge = daysOld(theirs)
  // The game's called off if a side doesn't make its first move in time: the side to move sees how long is left.
  const plies = confirmed.length
  const [waitFrom, setWaitFrom] = useState<{ plies: number; at: number } | null>(null)
  if (live && plies < 2 && waitFrom?.plies !== plies) setWaitFrom({ plies, at: plies === 0 && game?.createdAt ? Math.min(game.createdAt, Date.now()) : Date.now() })
  const firstLeft =
    live && plies < 2 && waitFrom && game && state
      ? Math.max(0, Math.ceil((ours ? FIRST_MOVE_MS - (now - state.at) : firstMoveMs(game.initial, game.increment) - (now - waitFrom.at)) / 1000))
      : null
  const firstNote = (c: Side) =>
    firstLeft != null &&
    // A friend's game waits long enough that only its last minute is worth saying.
    (!ours || firstLeft < 60) &&
    turn === c && (
      <span className={`player-sub ${firstLeft <= 10 ? 'bad' : ''}`} title={ours ? 'The game is called off if the first move doesn’t come in time' : 'Lichess calls the game off if the first move doesn’t come in time'}>
        {c === you ? 'Your move' : 'Their first move'} · called off in {Math.floor(firstLeft / 60)}:{String(firstLeft % 60).padStart(2, '0')}
      </span>
    )
  const note = theirs?.marked ? <span className="player-note bad">Marked by Lichess</span> : theirAge != null && theirAge < NEW_ACCOUNT_DAYS ? <span className="player-note warn">New account</span> : null
  const cardFor = (c: Side) =>
    card === c && game && <PlayerCard facts={factsBy[c] ?? null} name={game[c].name} ageDays={daysOld(factsBy[c])} yours={c === you} report={reportUrl(game[c].name, started.id)} onClose={() => setCard(null)} />

  const { account, username } = useAccount()
  const material = materialState(shown.fen)
  const clocks = state ? clockNow(state, now) : null
  const runningSide = state && live && state.moves.length >= 2 ? turn : null
  // Your time running low: red below the game's mark, and one pulse with a tick-tock as you cross it.
  const startMs = game?.initial ?? 0
  const nudging = useLowTimeNudge(live && clocks ? clocks[you] : null, startMs, settings.soundVolume)
  const bar = (c: Side) => {
    const p = game?.[c]
    const mine = c === you
    const ms = clocks?.[c]
    return (
      <PlayerBar
        color={c}
        name={p && !(mine && p.guest) ? `${p.title ? `${p.title} ` : ''}${p.name}` : mine ? (username ?? 'You') : 'Opponent'}
        rating={mine && afterRating ? String(afterRating.rating) : p?.rating != null ? `${p.rating}${factsBy[c]?.provisional ? '?' : ''}` : undefined}
        change={mine && afterRating ? signed(afterRating.diff) : undefined}
        avatar={mine && username ? <AvatarFace account={account} /> : ours && p && !p.guest ? <Face url={p.avatarUrl} name={p.name} /> : undefined}
        onName={p && !ours ? () => setCard((open) => (open === c ? null : c)) : undefined}
        note={mine ? undefined : note}
        sub={firstNote(c) || undefined}
        captured={material.captured[c]}
        advantage={material.advantage[c]}
        clock={
          ms != null && (
            <span className={`player-clock ${runningSide === c ? 'running' : ''} ${startMs && ms < lowTimeMs(startMs) ? 'low' : ''} ${mine && nudging ? 'nudge' : ''}`}>{formatClockFace(Math.max(0, ms) / 1000)}</span>
          )
        }
      />
    )
  }

  // A new game opens with both players face to face over the board for a moment, as the game arrives.
  const [intro, setIntro] = useState(fresh)
  const introShown = intro && Boolean(game) && confirmed.length < 2
  useEffect(() => {
    if (!introShown) return
    // A sound says the game is on, for when you looked away while it searched.
    playSound('start', settings.soundVolume)
    const t = setTimeout(() => setIntro(false), INTRO_MS)
    return () => clearTimeout(t)
    // Only the intro starting plays it, not a change of volume during it.
  }, [introShown])
  const face = (c: Side) => {
    const p = game![c]
    const mine = c === you
    return (
      <VsCard
        side={mine ? 'you' : 'them'}
        picture={
          <span className={`player-avatar ${c}`}>
            {mine && username ? <AvatarFace account={account} /> : ours && !p.guest ? <Face url={p.avatarUrl} name={p.name} /> : p.name[0]?.toUpperCase()}
          </span>
        }
        name={
          <>
            {p.title && <span className="opponent-title">{p.title}</span>}
            {mine && p.guest ? 'You' : p.name}
          </>
        }
        rating={p.rating}
      />
    )
  }

  const lastMove = shown.from && shown.to ? ([shown.from, shown.to] as [typeof shown.from, typeof shown.to]) : undefined
  const result = state && !live ? (state.winner === 'white' ? '1-0' : state.winner === 'black' ? '0-1' : state.status === 'aborted' || state.status === 'noStart' ? null : '1/2-1/2') : null
  const ends = result && viewPly === null ? endMarks(shown.fen, { result, termination: state!.status === 'resign' ? 'resignation' : state!.status === 'outoftime' ? 'timeout' : state!.status }) : undefined
  // Lichess lets either side call the game off until both have moved.
  const canAbort = live && confirmed.length < 2
  const offerFromThem = state?.drawOffer === other(you)
  const offerFromYou = state?.drawOffer === you
  const canClaim = gone && now >= gone.claimAt

  // While a game is on the board the event stream is its own, for a rematch. (A friend's holds it too: you're playing.)
  useEffect(() => holdEvents(), [])
  // After the game: a rematch, asked for by you (a challenge kept open until answered) or by your opponent.
  const [rematch, setRematch] = useState<{ ctrl: AbortController } | null>(null)
  const [incoming, setIncoming] = useState<IncomingChallenge | null>(null)
  useEffect(() => {
    if (!over || ours) return
    const ctrl = new AbortController()
    void watchEvents(
      {
        onGameStart: (g) => g.id !== started.id && onStarted(g),
        onChallenge: (c) => c.rematchOf === started.id && setIncoming(c),
        onChallengeGone: (id) => setIncoming((c) => (c?.id === id ? null : c)),
      },
      ctrl.signal,
      true,
    ).catch(() => {})
    return () => ctrl.abort()
  }, [over, ours, started.id, onStarted])
  useEffect(() => () => rematch?.ctrl.abort(), [rematch])
  // Who has asked for one: your opponent, or you.
  const wanted = ours ? ended?.rematch === other(you) : Boolean(incoming)
  const asked = ours ? ended?.rematch === you : Boolean(rematch)
  const askRematch = async () => {
    if (!game) return
    if (ours) {
      if (!(await did(started.id, 'rematch'))) say('Couldn’t ask for a rematch. Try again.')
      return
    }
    if (incoming) {
      if (!(await acceptChallenge(incoming.id))) say('Couldn’t accept the rematch. Try again.')
      return
    }
    const ctrl = new AbortController()
    setRematch({ ctrl })
    const done = await challenge(game[other(you)].name, game, other(you), ctrl.signal)
    setRematch((r) => (r?.ctrl === ctrl ? null : r))
    if (done === 'declined') say('Your opponent declined the rematch.')
    else if (done === 'failed') say('Lichess didn’t send the rematch. Your opponent may have left.')
  }

  const dropRematch = () => {
    if (ours) void actOn(started.id, 'norematch')
    else if (incoming) void declineChallenge(incoming.id).then(() => setIncoming(null))
  }
  const cancelRematch = () => (ours ? void actOn(started.id, 'norematch') : rematch?.ctrl.abort())

  const review = async () => {
    if (ours) return ended && onReview(friendPgn(ended, you), you)
    setReviewing(true)
    const pgn = await gamePgn(started.id)
    setReviewing(false)
    if (pgn) onReview(pgn, you)
    else say('Couldn’t get the game from Lichess. Try again.')
  }
  const headers = useMemo(() => (game && state ? { ...onlineHeaders(game, state), ...(ours && { Event: 'Rookahead · Friend game', Site: 'https://rookahead.com' }) } : {}), [game, state, ours])
  // Lichess's copy has the clocks; if it can't be had, the moves as they are here.
  const analyse = async () => {
    if (ours) return ended && onAnalyse(friendPgn(ended, you), you)
    setReviewing(true)
    const pgn = await gamePgn(started.id)
    setReviewing(false)
    onAnalyse(pgn ?? mainlineToPgn(tree, headers), you)
  }

  // Desktop: something to know or answer, at the foot of whichever page is open, so the moves stay where they are.
  const [endTitle, endDetail] = over ? endParts((ours ? friendEndText : endText)(state!, you)) : ['', '']
  const told = !state
    ? (notice ?? 'Connecting…')
    : (notice ??
      (over
        ? wanted
          ? `${incoming?.from ?? game?.[other(you)].name} wants a rematch`
          : asked
            ? 'Rematch offered. Waiting…'
            : null
        : downSince && now - downSince > 1500
          ? 'Reconnecting…'
          : offerFromThem
            ? `${game?.[other(you)].name ?? 'Your opponent'} offers a draw`
            : gone
              ? canClaim
                ? 'Your opponent left'
                : `Your opponent left. You can claim the win in ${Math.ceil((gone.claimAt - now) / 1000)} s.`
              : null))
  const answers = over ? (
    wanted && !asked ? (
      <>
        <button className="play-answer quiet" onClick={dropRematch}>
          Decline
        </button>
        <button className="play-answer" onClick={() => void askRematch()}>
          Accept
        </button>
      </>
    ) : asked ? (
      <button className="play-answer quiet" onClick={cancelRematch}>
        Cancel
      </button>
    ) : null
  ) : live && offerFromThem ? (
    <>
      <button className="play-answer quiet" onClick={() => void host.answerDraw(started.id, false)}>
        Decline
      </button>
      <button className="play-answer" onClick={() => void host.answerDraw(started.id, true)}>
        Accept
      </button>
    </>
  ) : live && canClaim ? (
    <button className="play-answer" onClick={() => void claimVictory(started.id).then((ok) => ok || say('Couldn’t claim the win yet.'))}>
      Claim the win
    </button>
  ) : null
  const offerDraw = () => void host.answerDraw(started.id, true).then((ok) => say(ok ? 'Draw offered' : 'Couldn’t offer a draw.'))

  // In Analysis's frame: the pages and buttons level with the player above the board, the cards with the board, and
  // the game's actions and the move buttons with the player below it. Once it's over, what to do next and how it
  // ended come first, and Share takes the place of the way to Lichess.
  const postKey = ours ? savedKey : lichessGameUrl(`https://lichess.org/${started.id}`)
  const postButton = result && line.length > 8 && postKey && <PostButton gameKey={postKey} users={{ chesscom: settings.chesscomUser, lichess: lichessUser }} theme={settings.boardTheme} coming />
  const again = ours ? 'New game' : `New ${timeText(nextClock)}`
  const desktopPanel = () => (
    <div className="an">
      <div className="an-top">
        {over && (
          <BackButton
            onClick={() => {
              onDone()
              navigate('/play')
            }}
          />
        )}
        <h1 className="sr-only">Online game</h1>
        <div className="an-tabs" role="tablist" aria-label="Game">
          {GAME_TABS.filter((t) => !ours || t.id !== 'chat').map((t) => (
            <button key={t.id} role="tab" aria-selected={sub === t.id} className="an-tab" onMouseDown={(e) => e.preventDefault()} onClick={() => setSub(t.id)}>
              {t.label}
              {t.id === 'chat' && unread > 0 && (
                <span className="an-tab-count" aria-label={`${unread} new`}>
                  {unread > 9 ? '9+' : unread}
                </span>
              )}
            </button>
          ))}
        </div>
        <span className="an-end" />
        {!over && !ours && (
          <a className="icon-btn rp-round" href={`https://lichess.org/${started.id}`} target="_blank" rel="noreferrer" aria-label="Open on Lichess" title="Open on Lichess">
            <SolidIcon name="out" />
          </a>
        )}
        {menu(boardTools({ onShare: () => setSharing(true), canShare: over && line.length > 1, focused, onFocus: toggleFocus, onFlip: () => setFlipped((f) => !f), phone }))}
      </div>
      {over && (
        <OverActions>
          {result && <QuietAction label={again} onClick={onAgain} />}
          <QuietAction label="Rematch" onClick={() => void askRematch()} disabled={!game || asked} />
          {result ? (
            <MainAction label={reviewing ? 'One moment…' : 'Review game'} onClick={() => void review()} disabled={reviewing || confirmed.length < 2} />
          ) : (
            <MainAction label={again} onClick={onAgain} />
          )}
        </OverActions>
      )}
      <div className="an-cards">
        {over && (
          <ResultCard
            result={!result ? null : state!.winner === null ? 'draw' : state!.winner === you ? 'win' : 'loss'}
            title={endTitle}
            detail={result ? endDetail : game?.rated ? 'No result, and your rating stays the same.' : 'No result.'}
            rating={result ? afterRating : null}
            post={postButton}
          />
        )}
        <section className="an-card an-moves">
          {sub === 'moves' ? (
            <>
              <p className="an-opening" title={opening ? `${opening.eco} ${opening.name}` : undefined}>
                {shownPly === 0 ? 'Starting position' : (opening?.name ?? '')}
              </p>
              <MoveList tree={tree} currentId={shown.id} onSelect={(id) => showPly(line.findIndex((n) => n.id === id))} report={null} times={times} emptyText="Your moves and your opponent’s appear here." />
            </>
          ) : sub === 'chat' ? (
            <ChatPanel lines={chat} game={game} you={you} over={over ? endText(state!, you) : null} rated={afterRating} onSend={(text) => sendChat(started.id, text)} id={started.id} reportBelow />
          ) : (
            <GameFacts game={game} you={you} ours={ours} />
          )}
          <div className={told ? 'play-told' : 'sr-only'}>
            <p role="status">{told ?? (over ? '' : yourTurn ? 'Your move' : 'Their move')}</p>
            {answers}
          </div>
        </section>
      </div>
      <div className="an-foot">
        {over ? (
          <AnalyseButton onClick={() => void analyse()} disabled={reviewing || line.length < 2} />
        ) : (
          <>
            <RoundButton icon="draw" label={offerFromYou ? 'Draw offered' : 'Offer a draw'} onClick={() => setConfirming('draw')} disabled={!live || offerFromYou || offerFromThem || confirmed.length < 2} />
            {canAbort ? (
              <RoundButton icon="abort" label="Abort" title="Abort: call the game off before it starts" onClick={() => setConfirming('abort')} />
            ) : (
              <RoundButton icon="resign" label="Resign" onClick={() => setConfirming('resign')} disabled={!live} />
            )}
          </>
        )}
        <MoveSteps ply={shownPly} last={lastPly} live={viewPly === null} onShow={showPly} />
      </div>
    </div>
  )

  const dialogs = (
    <>
      {confirming === 'resign' && (
        <ConfirmDialog
          title="Resign this game?"
          confirm="Resign"
          cancel="Keep playing"
          danger
          onConfirm={() => {
            setConfirming(null)
            void host.resign(started.id).then((ok) => ok || say('Couldn’t resign. Try again.'))
          }}
          onClose={() => setConfirming(null)}
        >
          {game?.rated ? 'Your opponent wins, and it counts for your Lichess rating.' : 'Your opponent wins.'}
        </ConfirmDialog>
      )}
      {confirming === 'draw' && (
        <ConfirmDialog
          title="Offer a draw?"
          confirm="Offer draw"
          cancel="Keep playing"
          onConfirm={() => {
            setConfirming(null)
            offerDraw()
          }}
          onClose={() => setConfirming(null)}
        >
          {`${game?.[other(you)].name ?? 'Your opponent'} can accept it or play on.`}
        </ConfirmDialog>
      )}
      {confirming === 'abort' && (
        <ConfirmDialog
          title="Abort this game?"
          confirm="Abort game"
          cancel="Keep playing"
          onConfirm={() => {
            setConfirming(null)
            void host.abort(started.id).then((ok) => ok || say('Couldn’t abort. Try again.'))
          }}
          onClose={() => setConfirming(null)}
        >
          {ours ? 'It’s called off before it starts, with no result.' : 'It’s called off before it starts: no result and no rating change. Abort often, though, and Lichess times you out from playing for a while.'}
        </ConfirmDialog>
      )}
      {sharing && (
        <ShareDialog
          onClose={() => setSharing(false)}
          line={line}
          currentNode={shown}
          headers={headers}
          orientation={orientation}
          report={null}
          boardTheme={settings.boardTheme}
          getToken={() => encodeShare(toSharedGame(line, headers, orientation, null))}
        />
      )}
    </>
  )

  // A phone, in Cassie's frame: round Back and Board settings at the top, your opponent over the board and you under
  // it, the moves on one line, and the game's buttons with the two arrows at the foot. Once it's over, a card on the
  // dimmed board says how it went; shut, the board moves up for a card to review the game, with Rematch and a new
  // game at the foot. The chat and the game's facts open in a sheet.
  const resultKind = !result ? null : state?.winner == null ? 'draw' : state.winner === you ? 'win' : 'loss'
  const [endShut, setEndShut] = useState(false)
  useEffect(() => {
    if (over && viewPly !== null) setEndShut(true)
  }, [over, viewPly])
  const endWords = result ? [endDetail, afterRating && `${afterRating.rating} (${signed(afterRating.diff)})`].filter(Boolean).join(' · ') : game?.rated ? 'No result, and your rating stays the same.' : 'No result.'
  const endCard = phone && over && !endShut && viewPly === null && (
    <div className="cassie-end" onClick={(e) => e.target === e.currentTarget && setEndShut(true)}>
      <section className="cassie-end-card" role="status">
        <button className="icon-btn rp-round cassie-end-x" onClick={() => setEndShut(true)} aria-label="Close" title="Close">
          <svg className="line-icon" viewBox="0 0 24 24" aria-hidden>
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
        {resultKind && <ResultMark result={resultKind} />}
        <strong>{endTitle}</strong>
        <p>{endWords}</p>
        {result ? (
          <MainAction label={reviewing ? 'One moment…' : 'Review game'} onClick={() => void review()} disabled={reviewing || confirmed.length < 2} />
        ) : (
          <MainAction label={again} onClick={onAgain} />
        )}
        <div className="cassie-end-two">
          {result && <QuietAction label={again} onClick={onAgain} />}
          <QuietAction label="Rematch" onClick={() => void askRematch()} disabled={!game || asked} />
        </div>
        {postButton}
      </section>
    </div>
  )
  // Behind a phone's gear, as behind Cassie's: the board's (Share once it's over, Flip), then the game's (its chat
  // and facts once it's over, Lichess), and Board settings last.
  const phoneTools: Tool[] = [
    ...boardTools({ onShare: () => setSharing(true), canShare: line.length > 1, focused, onFocus: toggleFocus, onFlip: () => setFlipped((f) => !f), phone }).filter((t) => over || t.label !== 'Share game'),
    ...(over
      ? [
          ...(ours ? [] : [{ label: unread ? `Chat (${unread} new)` : 'Chat', icon: <SolidIcon name="chat" />, onClick: () => setPhoneSheet('chat') }]),
          { label: 'Game info', icon: <SolidIcon name="info" />, onClick: () => setPhoneSheet('info') },
        ]
      : []),
    ...(ours ? [] : [{ label: 'Open on Lichess', icon: <SolidIcon name="out" />, onClick: () => window.open(`https://lichess.org/${started.id}`, '_blank', 'noreferrer') }]),
  ]
  if (phone)
    return (
      <>
        <div className="cassie-top">
          <BackButton
            onClick={() => {
              if (!over) return goBack('/')
              onDone()
              navigate('/play')
            }}
          />
          <Link to="/" className="page-header-home cassie-logo" aria-label="Rookahead home">
            <RookLogo />
            <StackedWordmark />
          </Link>
          <span className="an-end" />
          {over && <AnalyseButton onClick={() => void analyse()} disabled={reviewing || line.length < 2} />}
          {menu(phoneTools)}
        </div>
        <main className="play-layout play-game online-game">
          {dialogs}
          <section className="play-board">
            <div className="online-bar online-them">
              {bar(other(orientation))}
              {cardFor(other(orientation))}
            </div>
            <div className={`cassie-board ${introShown ? 'starting' : ''}`}>
              <Board
                fen={shown.fen}
                orientation={orientation}
                lastMove={lastMove}
                shapes={NO_SHAPES}
                theme={settings.boardTheme}
                coordinates={settings.coordinates}
                onMove={onMove}
                locked={!live || viewPly !== null || Boolean(sent?.problem) || (!settings.premoves && (Boolean(pending) || !yourTurn))}
                premove={settings.premoves ? you : undefined}
                pace={pace}
                autoQueen={settings.autoQueen}
                ends={ends}
              />
              {introShown && game && (
                <div className="cassie-start" aria-hidden>
                  <PieceMorph />
                  <p>{[game[other(you)].name, game[other(you)].rating].filter(Boolean).join(' · ')}</p>
                </div>
              )}
              {endCard}
            </div>
            <div className="online-bar">
              {bar(orientation)}
              {cardFor(orientation)}
            </div>
          </section>
          <aside className="panel play-panel">
            <div className={`an coach-phone cassie-phone online-phone ${over ? 'over' : ''}`}>
              {told ? (
                // Something to know or answer (a draw offer, a rematch, the win to claim, a lost connection): a card in
                // place of the moves and the buttons, as tall as they are, so the board stays put.
                <div className={`online-ask ${over ? 'after' : ''}`} role="status">
                  <p>
                    {(offerFromThem || offerFromYou) && <SolidIcon name="draw" />}
                    {told}
                  </p>
                  {answers ? <div className="online-ask-acts">{answers}</div> : offerFromYou && <span>Waiting for {game?.[other(you)].name ?? 'your opponent'}</span>}
                </div>
              ) : (
                <>
                <div className="cassie-strip">
                  <MoveStrip tree={tree} currentId={shown.id} onSelect={(id) => showPly(line.findIndex((n) => n.id === id))} />
                </div>
                {over && result && (
                  <button className="cassie-review" onClick={() => void review()} disabled={reviewing || confirmed.length < 2}>
                    {resultKind && <ResultMark result={resultKind} />}
                    <span className="cassie-review-words">
                      <strong>{reviewing ? 'One moment…' : 'Review the game'}</strong>
                      <span>{endWords === endDetail ? `${endTitle} ${endDetail}` : `${endTitle} · ${endWords}`}</span>
                    </span>
                    <NavIcon name="next" />
                  </button>
                )}
                <div className="an-foot">
                  {over ? (
                    <>
                      <QuietAction label="Rematch" onClick={() => void askRematch()} disabled={!game || asked} />
                      <button className="rv-go cassie-new" onClick={onAgain}>
                        {again}
                      </button>
                    </>
                  ) : (
                    <>
                      {!ours && (
                        <button className="icon-btn rp-round" onClick={() => setPhoneSheet('chat')} aria-label={unread ? `Chat, ${unread} new` : 'Chat'} title="Chat">
                          <SolidIcon name="chat" />
                          {unread > 0 && <span className="round-count online-unread">{unread > 9 ? '9+' : unread}</span>}
                        </button>
                      )}
                      <RoundButton icon="info" label="Game info" onClick={() => setPhoneSheet('info')} />
                      <RoundButton icon="draw" label={offerFromYou ? 'Draw offered' : 'Offer a draw'} onClick={() => setConfirming('draw')} disabled={!live || offerFromYou || offerFromThem || confirmed.length < 2} />
                      {canAbort ? (
                        <RoundButton icon="abort" label="Abort" title="Abort: call the game off before it starts" onClick={() => setConfirming('abort')} />
                      ) : (
                        <RoundButton icon="resign" label="Resign" onClick={() => setConfirming('resign')} disabled={!live} />
                      )}
                    </>
                  )}
                  <MoveSteps ply={shownPly} last={lastPly} live={viewPly === null} onShow={showPly} />
                </div>
                </>
              )}
            </div>
          </aside>
          {phoneSheet && (
            <Sheet
              bottom
              title={phoneSheet === 'chat' ? 'Chat' : 'Game info'}
              action={
                phoneSheet === 'chat' &&
                game && (
                  <a className="btn ghost small sheet-report" href={reportUrl(game[other(you)].name, started.id)} target="_blank" rel="noreferrer">
                    <SolidIcon name="report" />
                    Report
                  </a>
                )
              }
              sub={game ? `${nameOf(game.white)} vs ${nameOf(game.black)}` : undefined}
              onClose={() => setPhoneSheet(null)}
            >
              {phoneSheet === 'chat' ? (
                <ChatPanel lines={chat} game={game} you={you} over={over ? endText(state!, you) : null} rated={afterRating} onSend={(text) => sendChat(started.id, text)} id={started.id} />
              ) : (
                <InfoPanel game={game} state={state} you={you} ours={ours} rated={afterRating} id={started.id} onReview={result ? () => void review() : undefined} reviewing={reviewing} />
              )}
            </Sheet>
          )}
        </main>
      </>
    )

  return (
    <main className="play-layout play-game online-game">
      {dialogs}
      {focused && (
        <FocusPlayers onLeave={toggleFocus}>
          {bar(other(orientation))}
          {bar(orientation)}
        </FocusPlayers>
      )}
      <section className="play-board">
        {focused ? (
          cardFor(other(orientation))
        ) : (
          <div className="online-bar">
            {bar(other(orientation))}
            {cardFor(other(orientation))}
          </div>
        )}
        <Board
          fen={shown.fen}
          orientation={orientation}
          lastMove={lastMove}
          shapes={NO_SHAPES}
          theme={settings.boardTheme}
          coordinates={settings.coordinates}
          onMove={onMove}
          // Your move on its way to Lichess already stands on the board, so with premoves on you can queue the next one
          // straight away (blitzing through premoves); only a send that went wrong holds the board until it's settled.
          locked={!live || viewPly !== null || Boolean(sent?.problem) || (!settings.premoves && (Boolean(pending) || !yourTurn))}
          premove={settings.premoves ? you : undefined}
          pace={pace}
          autoQueen={settings.autoQueen}
          ends={ends}
        />
        {focused ? (
          cardFor(orientation)
        ) : (
          <div className="online-bar">
            {bar(orientation)}
            {cardFor(orientation)}
          </div>
        )}
        {introShown && (
          <div className="vs-intro" aria-hidden>
            {face(other(orientation))}
            <span className="vs-chip">VS</span>
            {face(orientation)}
          </div>
        )}
      </section>

      <aside className="panel play-panel">{desktopPanel()}</aside>
    </main>
  )
}

const ago = (days: number) => (days < 1 ? 'today' : days === 1 ? 'yesterday' : days < 60 ? `${days} days ago` : days < 730 ? `${Math.round(days / 30)} months ago` : `${Math.round(days / 365)} years ago`)
// The country by name: Windows draws flag emoji as two letters.
const countryOf = (code: string) => {
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) ?? code
  } catch {
    return code
  }
}

/**
 * A player at a glance, from their Lichess account: how old it is, how much they've played, any mark. Your
 * opponent's warns about a young account; yours adds the way to your profile here.
 */
function PlayerCard({ facts, name, ageDays, yours, report, onClose }: { facts: PlayerFacts | null; name: string; ageDays: number | null; yours: boolean; report: string; onClose: () => void }) {
  useEffect(() => {
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent) {
        if (e.key !== 'Escape') return
        // This Esc is the card's: Focus, which listens on the window, doesn't hear it.
        e.stopPropagation()
        onClose()
      } else if (!(e.target as HTMLElement).closest('.opponent-card, .player-name-btn')) onClose()
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', close)
    }
  }, [onClose])
  // Your own account gets no warnings.
  const isNew = !yours && ageDays != null && ageDays < NEW_ACCOUNT_DAYS
  const watch = (bad: boolean) => (!yours && bad ? 'warn' : '')
  return (
    <div className="opponent-card" role="dialog" aria-label={`About ${name}`}>
      <div className="opponent-head">
        <strong>
          {facts?.title && <span className="opponent-title">{facts.title}</span>}
          {facts?.name ?? name}
        </strong>
        {facts?.country && <span className="opponent-country">{countryOf(facts.country)}</span>}
      </div>
      {!facts ? (
        <p className="muted">Reading their Lichess account…</p>
      ) : (
        <dl className="opponent-facts">
          <div className={isNew ? 'warn' : ''}>
            <dt>Joined</dt>
            <dd>{ageDays == null ? '—' : ago(ageDays)}</dd>
          </div>
          <div className={watch(facts.rated < 50)}>
            <dt>Rated games</dt>
            <dd>{facts.rated.toLocaleString('en-US')}</dd>
          </div>
          <div className={watch(facts.provisional)}>
            <dt>Rating here</dt>
            <dd>
              {facts.rating ?? '—'}
              {facts.provisional ? '?' : ''} <small>{facts.speedGames} games</small>
            </dd>
          </div>
        </dl>
      )}
      {facts?.marked && <p className="opponent-alert">Lichess has marked this account for breaking its rules.</p>}
      {facts && !facts.marked && isNew && <p className="opponent-warn">A new account: most are fine, but keep an eye on it.</p>}
      <div className="opponent-links">
        {yours && (
          <Link to="/profile" className="btn ghost small">
            Your profile
          </Link>
        )}
        <a className="btn ghost small" href={facts?.url ?? `https://lichess.org/@/${name}`} target="_blank" rel="noreferrer">
          Profile on Lichess
        </a>
        {!yours && (
          <a className="btn ghost small" href={report} target="_blank" rel="noreferrer">
            Report
          </a>
        )}
      </div>
    </div>
  )
}

/**
 * Lichess's report form for a player, on lichess.org (apps can't send reports): the player filled in and, as the
 * form does for a forum post, the reason (verbal abuse) and the game's link in the text.
 */
const reportUrl = (name: string, id: string) =>
  `https://lichess.org/report?username=${encodeURIComponent(name)}&reason=verbalabuse&postUrl=${encodeURIComponent(`https://lichess.org/${id}`)}`

const speedName = (g: Game) => SPEED_LABEL[speedOf(g.initial, g.increment)]
const timeOf = (g: Game) => timeText(`${g.initial / 60000}+${g.increment / 1000}`)
const nameOf = (p: Game['white']) => `${p.title ? `${p.title} ` : ''}${p.name}${p.rating != null ? ` (${p.rating})` : ''}`

/** Quick things to say, a tap each: hello while the game is on, good game after it. */
const SAY_DURING = ['Hi', 'Good luck', 'Have fun']
const SAY_AFTER = ['Good game', 'Well played', 'Thanks', 'Rematch?']

/**
 * The players' chat, inside the panel (it never covers the board or the game): the game's start and end as
 * notes, Lichess's own messages, and what you and your opponent say.
 */
function ChatPanel({ lines, game, you, over, rated, onSend, id, reportBelow }: { lines: ChatLine[]; game: Game | null; you: Side; over: string | null; rated: { rating: number; diff: number } | null; onSend: (text: string) => Promise<boolean>; id: string; reportBelow?: boolean }) {
  const [draft, setDraft] = useState('')
  const [failed, setFailed] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  // The newest line in view, as a chat app does.
  useEffect(() => {
    const el = list.current
    if (el) el.scrollTop = el.scrollHeight
  }, [lines.length, over])
  const send = async (text: string) => {
    const said = text.trim()
    if (!said) return
    setDraft('')
    setFailed(false)
    if (!(await onSend(said))) {
      setDraft(said)
      setFailed(true)
    }
  }
  const mine = game?.[you].name.toLowerCase()
  // Desktop: once your opponent has written something, a way to report it to Lichess, under what they said. (A
  // phone's chat has Report at its head.)
  const them = game?.[other(you)].name
  const theySaid = Boolean(them) && lines.some((l) => l.user.toLowerCase() === them!.toLowerCase())
  return (
    <div className="online-chat">
      <div className="online-chat-lines" ref={list} aria-live="polite">
        {game && (
          <p className="online-chat-note">
            <strong>New game</strong>
            <span>
              {nameOf(game.white)} vs {nameOf(game.black)}
            </span>
            <span className="muted">
              {timeOf(game)} · {game.rated ? 'Rated' : 'Casual'}
            </span>
          </p>
        )}
        {lines.map((l, i) =>
          l.user === 'lichess' ? (
            <p key={i} className="online-chat-note lichess">
              {l.text}
            </p>
          ) : (
            <p key={i} className={`online-chat-line ${l.user.toLowerCase() === mine ? 'mine' : ''}`}>
              <strong>{l.user}</strong> {l.text}
            </p>
          ),
        )}
        {reportBelow && theySaid && (
          <a className="online-chat-report" href={reportUrl(them!, id)} target="_blank" rel="noreferrer">
            <SolidIcon name="report" />
            Report {them} on Lichess
          </a>
        )}
        {over && (
          <p className="online-chat-note">
            <strong>Game over</strong>
            <span>{over}</span>
            {rated && (
              <span className="muted">
                Your Lichess rating is now {rated.rating} ({signed(rated.diff)})
              </span>
            )}
          </p>
        )}
      </div>
      <div className="online-chat-quick" aria-label="Quick messages">
        {(over ? SAY_AFTER : SAY_DURING).map((t) => (
          <button key={t} className="setup-tile" onClick={() => void send(t)}>
            {t}
          </button>
        ))}
      </div>
      <form
        className="online-chat-form"
        onSubmit={(e) => {
          e.preventDefault()
          void send(draft)
        }}
      >
        <input className="setup-input" value={draft} maxLength={CHAT_MAX} placeholder="Send a message…" aria-label="Message" onChange={(e) => setDraft(e.target.value)} />
        <button className="online-chat-send" disabled={!draft.trim()} aria-label="Send" title="Send">
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d="M12 19V5M6 11l6-6 6 6" />
          </svg>
        </button>
      </form>
      {failed && <p className="form-error">Lichess didn’t take that message. Try again.</p>}
    </div>
  )
}

/** Desktop's Info page: the game's time, whether it's rated, when it started and who's playing. */
function GameFacts({ game, you, ours }: { game: Game | null; you: Side; ours: boolean }) {
  if (!game) return <div className="play-facts" />
  const them = game[other(you)]
  const facts = [
    ['Time', `${speedName(game)} ${timeOf(game)}`],
    ['Type', game.rated ? 'Rated' : 'Casual'],
    ...(game.createdAt ? [['Started', new Date(game.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })]] : []),
    ['White', nameOf(game.white)],
    ['Black', nameOf(game.black)],
  ]
  return (
    <div className="play-facts">
      <dl>
        {facts.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {!ours ? (
        <a className="link-btn" href={`https://lichess.org/@/${them.name}`} target="_blank" rel="noreferrer">
          {them.name}’s profile on Lichess
        </a>
      ) : (
        !them.guest && (
          <Link className="link-btn" to={profilePath(them.name)}>
            {them.name}’s profile
          </Link>
        )
      )}
    </div>
  )
}

/** A phone's facts: when it started, its time, the players; once it's over, the result and what to do next. */
function InfoPanel({
  game,
  state,
  you,
  ours,
  rated,
  id,
  onReview,
  reviewing,
}: {
  game: Game | null
  state: OnlineState | null
  you: Side
  ours: boolean
  rated: { rating: number; diff: number } | null
  id: string
  onReview?: () => void
  reviewing: boolean
}) {
  const over = state && !LIVE_STATUSES.has(state.status)
  const them = game?.[other(you)]
  const result = !state || !over ? null : state.winner === 'white' ? '1-0' : state.winner === 'black' ? '0-1' : state.status === 'aborted' || state.status === 'noStart' ? null : '½-½'
  return (
    <div className="panel-body online-info">
      {over && (
        <div className="online-info-result">
          <strong>{(ours ? friendEndText : endText)(state, you)}</strong>
          {result && <span className="muted">{result}</span>}
          {rated && (
            <span>
              Your Lichess rating is now <b>{rated.rating}</b> ({signed(rated.diff)})
            </span>
          )}
        </div>
      )}
      {game && (
        <dl className="online-info-facts">
          {game.createdAt && (
            <div>
              <dt>Started</dt>
              <dd>{new Date(game.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</dd>
            </div>
          )}
          <div>
            <dt>Time</dt>
            <dd>
              {timeOf(game)} · {speedName(game)}
            </dd>
          </div>
          <div>
            <dt>Type</dt>
            <dd>{game.rated ? 'Rated' : 'Casual'}</dd>
          </div>
          <div>
            <dt>White</dt>
            <dd>{nameOf(game.white)}</dd>
          </div>
          <div>
            <dt>Black</dt>
            <dd>{nameOf(game.black)}</dd>
          </div>
        </dl>
      )}
      <div className="online-info-links">
        {onReview && (
          <button className="link-btn" onClick={onReview} disabled={reviewing}>
            {reviewing ? 'Getting the game…' : 'Review this game'}
          </button>
        )}
        {!ours && (
          <a className="link-btn" href={`https://lichess.org/${id}`} target="_blank" rel="noreferrer">
            Open on Lichess
          </a>
        )}
        {ours && them && !them.guest && (
          <Link className="link-btn" to={profilePath(them.name)}>
            {them.name}’s profile
          </Link>
        )}
        {!ours && them && (
          <a className="link-btn" href={`https://lichess.org/@/${them.name}`} target="_blank" rel="noreferrer">
            {them.name}’s profile on Lichess
          </a>
        )}
      </div>
    </div>
  )
}
