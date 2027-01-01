import type { DrawShape } from '@lichess-org/chessground/draw'
import type { Key } from '@lichess-org/chessground/types'
import { Chess, DEFAULT_POSITION } from 'chess.js'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Board } from '../components/Board'
import { BoardOptions } from '../components/BoardOptions'
import { CassieStage } from '../components/CassieStage'
import { TypedLine } from '../components/TypedLine'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { MoveList } from '../components/MoveList'
import { GearMenu } from '../components/GearMenu'
import { NavIcon } from '../components/NavIcons'
import { Sheet } from '../components/Sheet'
import { PageHeader } from '../components/PageHeader'
import { PostButton } from '../components/PostButton'
import { Captured, PlayerBar } from '../components/PlayerBar'
import { MoveStrip } from '../components/MoveStrip'
import { ResultMark } from '../components/ResultMark'
import { RookLogo } from '../components/RookLogo'
import { ToolFan, type Tool } from '../components/ToolFan'
import { StackedWordmark } from '../components/Wordmark'
import { ROOK_PATH } from '../components/RookCoach'
import { ScrollArea } from '../components/ScrollArea'
import { ScrollHandle } from '../components/ScrollHandle'
import { SettingsDialog } from '../components/SettingsDialog'
import { ShareDialog } from '../components/ShareDialog'
import { HomePanel } from '../components/HomePanel'
import { PlayFront } from '../components/HomePlay'
import { LichessLogo } from '../components/LichessLogo'
import { PieceMorph } from '../components/PieceMorph'
import { Link } from '../components/Link'
import { AvatarFace, Gear } from '../components/UserCard'
import { useEngine } from '../hooks/useEngine'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { useMoveSounds } from '../hooks/useMoveSounds'
import { useLowTimeNudge } from '../hooks/useLowTime'
import { LEFT_ALONE_MS, useAwake } from '../lib/awake'
import { endMarks } from '../lib/gameEnd'
import { cassieMove } from '../lib/cassieMove'
import { CLOCK_GROUPS, clockLabel, flagged, lowTimeMs, pause, press, remaining, resume, startClock, timeText, type ClockSetting } from '../lib/clock'
import { winPercent, type Color } from '../lib/evaluation'
import { gameMeta, saveFinished } from '../lib/finishedGame'
import { useMyGames } from '../hooks/useMyGames'
import { useImmersive } from '../lib/immersive'
import { LEVELS, levelInfo } from '../lib/levels'
import { materialState } from '../lib/material'
import { loadOpeningBook, openingOf, type OpeningBook } from '../lib/openings'
import { acceptsDraw, DRAW_AFTER_PLIES, outcomeOf, playHeaders, playPgn, takebackPlies, type Outcome } from '../lib/playGame'
import { loadCoachSetup, saveCoachSetup, type CoachSetup } from '../lib/coachPlay'
import { clearLiveGame, loadLiveGame, loadSetup, saveLiveGame, saveSetup, takeLevelAsk, takePracticeAsk, type LiveGame, type PlaySetup, type PracticeAsk } from '../lib/playStore'
import { canPlay, connectLichess, useLichess } from '../lib/lichessAuth'
import {
  challengeFriend,
  loadLiveOnline,
  FRIEND_CLOCKS,
  saveLiveOnline,
  seek,
  type FriendClock,
  type OnlineClock,
  type Side,
  type StartedGame,
} from '../lib/lichessPlay'
import { useFriends } from '../lib/friends'
import { cancelInvite, clearNote, GAME_TEXT, gameUrl, inviteToGame, subscribeWaiting, waitingNow, type FriendGame } from '../lib/friendGame'
import { canShare, shareLink } from '../lib/nativeApp'
import { answerChallenge, challengerName, takeStarted, useChallenges } from '../lib/challenges'
import { useLichessOnline } from '../lib/lichessOnline'
import type { Speed } from '../lib/speed'
import { loadOnlineSetup, saveOnlineSetup, takeFriendAsk, takeSeekAsk, type OnlineSetup } from '../lib/onlineSetup'
import { gameKey } from '../lib/reviewCache'
import { goBack, navigate, onReselect, playView, setGameOn, swapPlay, usePathname, type PlayView } from '../lib/router'
import { encodeShare, toSharedGame } from '../lib/share'
import { writeSession } from '../lib/session'
import { openAccountPage, useAccount } from '../lib/account'
import { Face } from '../components/DefaultFace'
import { OpponentRow } from './play/OpponentRow'
import { LINK } from '../components/PeopleIcons'
import type { Settings } from '../lib/settings'
import { playSound } from '../lib/sound'
import { formatClockFace, timeSpent } from '../lib/clocks'
import { addLine, createTree, mainline, ROOT_ID } from '../lib/tree'
import { CoachGameView } from './play/CoachGame'
import { CoachSetupView, CoachTop } from './play/CoachSetup'
import { useCassieLine } from './play/cassieLines'
import { useCassieTalk } from './play/cassieTalk'
import { OnlineGameView } from './play/OnlineGame'
import { StepSlider } from './play/StepSlider'
import {
  AnalyseButton,
  BackButton,
  boardTools,
  FocusPlayers,
  MainAction,
  MoveSteps,
  ONLINE_CLOCK_GROUPS,
  onlineGroup,
  OnlineTime,
  OverActions,
  QuietAction,
  ResultCard,
  RoundButton,
  SidePicker,
  TimeRows,
  useFocus,
  VsCard,
  type ClockGroup,
} from './play/parts'

interface Props {
  /** Play is the page showing. Leaving it after a game has ended clears the board for the next one. */
  active: boolean
  settings: Settings
  updateSettings: (patch: Partial<Settings>) => void
  /** A game has been put in the session: show it in Analysis. */
  onOpenAnalysis: () => void
}

const other = (c: Color): Color => (c === 'white' ? 'black' : 'white')
const turnOf = (fen: string): Color => (fen.split(' ')[1] === 'b' ? 'black' : 'white')
const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const t = setTimeout(resolve, ms)
    signal.addEventListener('abort', () => {
      clearTimeout(t)
      resolve()
    })
  })

/** How long a new game's face-to-face lasts, ms (index.css times its parts to it; the online game's is the same). */
const INTRO_MS = 1900

/** Resumed games continue their clock from where it stopped: time away isn't charged. */
function restoreGame(): LiveGame | null {
  const g = loadLiveGame()
  if (!g) return null
  return g.clock && !g.outcome ? { ...g, clock: resume(g.clock, Date.now()) } : g
}

/** Play against the computer: pick a level, play with takebacks and hints, then review. */
export function PlayPage({ active, settings, updateSettings, onOpenAnalysis }: Props) {
  const [boardSettings, setBoardSettings] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)
  // Board settings sit by the game's heading (and the setup card's), where your eyes are.
  const gear = (
    <button className="icon-btn panel-gear" onClick={() => setBoardSettings(true)} aria-label="Board settings" title="Board settings">
      <Gear />
    </button>
  )
  // The same, round, in the row of buttons on desktop's game and setup pages.
  const nut = (
    <button className="icon-btn rp-round an-nut" onClick={() => setBoardSettings(true)} aria-label="Board settings" title="Board settings">
      <Gear />
    </button>
  )
  const { engine, status } = useEngine('lite', { threads: 1, hashMb: 32 })
  const ready = status?.state === 'ready'
  const [setup, setSetup] = useState<PlaySetup>(loadSetup)
  const [coachSetup, setCoachSetup] = useState<CoachSetup>(loadCoachSetup)
  const [game, setGame] = useState<LiveGame | null>(restoreGame)
  // A game started here (not one a reload came back to) opens with the two players face to face, like an online one.
  const [freshGame, setFreshGame] = useState<string | null>(null)
  // Online: the game you're playing on Lichess (kept, so a reload goes back to it), and the search for one.
  const [onlineSetup, setOnlineSetup] = useState<OnlineSetup>(loadOnlineSetup)
  const [online, setOnline] = useState<StartedGame | null>(loadLiveOnline)
  // The online game that has ended: it stays on the board until you leave, then Play is the setup again.
  const [overId, setOverId] = useState<string | null>(null)
  const onlineOver = Boolean(online && online.id === overId)
  const markOver = useCallback(() => setOverId(online?.id ?? null), [online?.id])
  const [searching, setSearching] = useState<{ since: number; ctrl: AbortController; friend?: string } | null>(null)
  useAwake(active && Boolean(searching), LEFT_ALONE_MS)
  const [onlineNote, setOnlineNote] = useState<string | null>(null)
  const phone = useMediaQuery('(max-width: 1140px)')
  // A game's gear, with the game's tools: on desktop they come out beside it as you point at it, on a phone it opens a
  // menu of them.
  const menu = (tools: Tool[]) =>
    phone ? <GearMenu tools={tools} onSettings={() => setBoardSettings(true)} /> : <ToolFan tools={tools} onSettings={() => setBoardSettings(true)} always name="Board settings" />
  useEffect(() => () => searching?.ctrl.abort(), [searching])

  // A rematch started from the game's end: the next game takes its place.
  // A game that starts here (not one a reload came back to) opens with the two players face to face.
  const [freshId, setFreshId] = useState<string | null>(null)
  // Your invite to a game here, waiting for its other player.
  const invite = useSyncExternalStore(subscribeWaiting, waitingNow)
  const startOnline = useCallback((g: StartedGame) => {
    cancelInvite()
    saveLiveOnline(g)
    setFreshId(g.id)
    setOnline(g)
  }, [])
  // A challenge you accepted (in the bell, or on Play): its game takes the board. A game against Cassie or the coach
  // still going is put by, its clock stopped, and is back once the online one is done with.
  const { started } = useChallenges()
  const putBy = useRef(false)
  useEffect(() => {
    if (!started) return
    takeStarted()
    putBy.current = Boolean(game && !game.outcome)
    setGame(null)
    startOnline(started)
  }, [started, game, startOnline])
  useEffect(() => {
    // (Only with Play showing: its clock runs from here.)
    if (online || !active || !putBy.current) return
    putBy.current = false
    setGame((g) => g ?? restoreGame())
  }, [online, active])
  // A finished online game whose analysis or review you went to see: it stays on Play's board meanwhile, so a
  // rematch you offered (or were offered) still stands. One that starts while you're there brings you back to play it.
  const [keptId, setKeptId] = useState<string | null>(null)
  const kept = Boolean(online && online.id === keptId)
  const shownNow = useRef(active)
  useEffect(() => {
    shownNow.current = active
  }, [active])
  const startRematch = useCallback(
    (g: StartedGame) => {
      setKeptId(null)
      startOnline(g)
      if (!shownNow.current) navigate('/play/online')
    },
    [startOnline],
  )
  /** An online game's PGN, opened as a review or on the Analysis board. */
  const openOnline = (pgn: string, color: Side, how: { review: true } | { engine: true }) => {
    setKeptId(online?.id ?? null)
    writeSession({ pgn, orientation: color, currentPly: 0, evals: {}, ...how, from: '/play/online' })
    onOpenAnalysis()
  }

  const findOpponent = async (s: OnlineSetup) => {
    saveOnlineSetup(s)
    cancelInvite()
    setOnlineNote(null)
    const ctrl = new AbortController()
    const since = Date.now()
    setSearching({ since, ctrl })
    const found = await seek(s.clock, s.rated, ctrl.signal)
    setSearching((was) => (was?.ctrl === ctrl ? null : was))
    if (found === 'refused') setOnlineNote(`Lichess turned the search down. ${TIMED_OUT} Otherwise check lichess.org for a game already open there.`)
    else if (found) startOnline(found)
    // A search Lichess ends almost at once (a real one runs until someone joins) is usually a time-out.
    else if (!ctrl.signal.aborted) setOnlineNote(Date.now() - since < QUICK_END_MS ? `Lichess ended the search straight away. ${TIMED_OUT}` : 'No opponent turned up. Try again, or pick another time control.')
  }
  // A friend, by their Lichess username: the challenge stays open until they answer (or you call it off).
  // Without one it's a game here: for a friend by name, or whoever opens your link (friendGame.ts).
  const challengeOne = async (s: OnlineSetup, who: Who) => {
    saveOnlineSetup(s)
    setOnlineNote(null)
    if (!who.lichess) return inviteToGame(s.friendClock, s.color, who.mate)
    const friend = who.lichess
    cancelInvite()
    const ctrl = new AbortController()
    setSearching({ since: Date.now(), ctrl, friend })
    const found = await challengeFriend(friend, s.friendClock, who.rated, s.color, ctrl.signal)
    setSearching((was) => (was?.ctrl === ctrl ? null : was))
    if (found === 'declined') setOnlineNote(`${friend} declined the challenge.`)
    else if (found === 'failed') setOnlineNote(`Lichess didn’t send it. Check the username, and that ${friend} takes challenges.`)
    else if (found) startOnline(found)
  }
  // Which part of Play is showing: its front (the ways to play) or one way's setup.
  const pathname = usePathname()
  const view = playView(pathname)
  // A phone has all of Play full screen, over the tab bar.
  useImmersive(active && phone)
  const running = Boolean((game && !game.outcome) || (online && !onlineOver))
  useEffect(() => setGameOn(running), [running])
  // The next game from a finished one (its New button or New game tab): the finished game goes, and the search
  // runs on Play online's board, the opponent's place showing it. From another part of Play it goes there first.
  const [seekNext, setSeekNext] = useState(false)
  const searchAgain = () => {
    saveLiveOnline(null)
    setOnline(null)
    if (view === 'online' || (phone && view === 'hub')) void findOpponent(onlineSetup)
    else {
      setSeekNext(true)
      navigate('/play/online')
    }
  }
  useEffect(() => {
    if (!seekNext || view !== 'online' || online) return
    setSeekNext(false)
    void findOpponent(onlineSetup)
  })
  // Home's Play button: it saved the time it was pressed at, and the search starts here as Play shows (before the
  // first paint, so the choices never flash by on the way to it).
  useLayoutEffect(() => {
    if (!active || view !== 'online' || !takeSeekAsk()) return
    const asked = loadOnlineSetup()
    setOnlineSetup(asked)
    if (!online && !game && !searching) void findOpponent(asked)
  })
  // Play beside someone's name, or Invite by link: they're the one picked.
  useLayoutEffect(() => {
    const who = active && view === 'friend' ? takeFriendAsk() : null
    if (who) setOnlineSetup((s) => ({ ...s, ...who }))
  })
  // What came of your last invite is said until you leave.
  useEffect(() => (view === 'friend' ? () => void clearNote() : undefined), [view])
  // Moving between them after a game has ended: the game is saved, so the setup comes back.
  const [lastPath, setLastPath] = useState(pathname)
  if (pathname !== lastPath) {
    setLastPath(pathname)
    if (game?.outcome) setGame(null)
    // Off to its analysis, or back from it, a kept game stays.
    const keeping = kept && (pathname === '/analysis' || (pathname === '/play/online' && lastPath === '/analysis'))
    if (onlineOver && !keeping) setOnline(null)
    if (keptId && pathname !== '/analysis') setKeptId(null)
    // A search (or a challenge) belongs to the setup it was started from.
    searching?.ctrl.abort()
    setOnlineNote(null)
  }
  // Left the page after the game ended: it's saved in My recent games, so come back to a new setup.
  if (!active && game?.outcome) setGame(null)
  // An online game that ended is on Lichess (and in My games), so it goes the same way.
  if (!active && onlineOver && !kept) setOnline(null)
  // Clicking Play again after the game ended does the same.
  useEffect(() => onReselect((path) => path === '/play' && setGame((g) => (g?.outcome ? null : g))), [])
  useEffect(() => onReselect((path) => path === '/play' && onlineOver && setOnline(null)), [onlineOver])

  /** A new game; `from` a position (Play it out) it's practice: no clock, no intro, not saved or counted. */
  const start = (s: PlaySetup, from?: PracticeAsk) => {
    if (!from) saveSetup(s)
    const color: Color = from?.color ?? (s.color === 'random' ? (Math.random() < 0.5 ? 'white' : 'black') : s.color)
    const startFen = from?.fen ?? DEFAULT_POSITION
    const played: PlaySetup = from ? { ...s, color, clock: 'none' } : s
    const now = Date.now()
    const id = `${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`
    setFreshGame(from ? null : id)
    setGame({
      id,
      startFen,
      color,
      setup: played,
      moves: [],
      // The clocks start once the players' face-to-face has cleared.
      clock: startClock(played.clock, now + INTRO_MS, turnOf(startFen)),
      takebacks: 0,
      hints: 0,
      outcome: null,
      startedAt: now,
      saved: false,
      practice: from ? { from: from.from } : undefined,
    })
  }
  /** A game with the coach: no clock, she plays her best, and she checks each of your moves. */
  const startCoach = (s: CoachSetup) => {
    saveCoachSetup(s)
    setCoachSetup(s)
    const now = Date.now()
    setGame({
      id: `${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      startFen: DEFAULT_POSITION,
      color: s.color,
      // Her level isn't used: it's kept for the games list, as the strongest.
      setup: { level: 8, color: s.color, clock: 'none' },
      moves: [],
      clock: null,
      takebacks: 0,
      hints: 0,
      outcome: null,
      startedAt: now,
      saved: false,
      coach: { mode: s.mode, passed: 0, stopped: [], found: [], chat: [] },
    })
  }
  // Play it out: a position handed over from a puzzle or a board starts as Play shows (before the first paint).
  useLayoutEffect(() => {
    if (!active || view !== 'computer') return
    const ask = takePracticeAsk()
    if (!ask) return
    if (online) {
      saveLiveOnline(null)
      setOnline(null)
    }
    start(setup, ask)
  })
  useEffect(() => {
    if (!active || view !== 'computer') return
    const level = takeLevelAsk()
    if (level) setSetup((s) => ({ ...s, level }))
  })

  /** A game against Cassie, opened as a review or on the Analysis board. */
  const openGame = (g: LiveGame, how: { review: true } | { engine: true }) => {
    writeSession({ pgn: playPgn(g.moves, gameMeta(g), g.clocks), orientation: g.color, currentPly: 0, evals: {}, ...how, from: g.coach ? '/play/coach' : '/play/computer' })
    onOpenAnalysis()
  }

  return (
    <div className="play-page">
      {/* Phones: Back and the page's name on a setup (a friend's). Games, the front, Cassie's and the coach's setups and Play
          online have their own top. */}
      {!online && !game && view !== 'hub' && view !== 'computer' && view !== 'coach' && !(phone && (view === 'online' || view === 'friend')) && (
        <PageHeader
          // Desktop has the page's heading and actions in the panel, so the board gets the height.
          phoneOnly
          title="Play"
          back="/play"
          phoneTitle={WAY_TITLES[view]}
        >
          {phone && gear}
        </PageHeader>
      )}
      {boardSettings && (
        <SettingsDialog title="Board settings" onClose={() => setBoardSettings(false)}>
          <BoardOptions settings={settings} onChange={updateSettings} preview play coach={Boolean(game?.coach)} />
        </SettingsDialog>
      )}
      {online ? (
        <OnlineGameView
          key={online.id}
          started={online}
          fresh={online.id === freshId}
          settings={settings}
          phone={phone}
          active={active}
          menu={menu}
          onReview={(pgn, color) => openOnline(pgn, color, { review: true })}
          onAnalyse={(pgn, color) => openOnline(pgn, color, { engine: true })}
          onAgain={
            online.ours
              ? () => {
                  saveLiveOnline(null)
                  setOnline(null)
                  navigate('/play/friend')
                }
              : searchAgain
          }
          nextClock={onlineSetup.clock}
          onStarted={startRematch}
          onOver={markOver}
          onDone={() => {
            saveLiveOnline(null)
            setOnline(null)
          }}
        />
      ) : game?.coach ? (
        <CoachGameView
          key={game.id}
          phone={phone}
          active={active}
          menu={menu}
          sharing={shareOpen}
          onShare={() => setShareOpen(true)}
          onCloseShare={() => setShareOpen(false)}
          game={game}
          setGame={setGame}
          engine={ready ? engine : null}
          settings={settings}
          onNewGame={() => {
            clearLiveGame()
            if (view === 'coach') swapPlay(() => setGame(null))
            else {
              if (!game.outcome) setGame(null)
              navigate('/play/coach')
            }
          }}
          onReview={() => openGame(game, { review: true })}
          onAnalyse={() => openGame(game, { engine: true })}
        />
      ) : game ? (
        <GameView
          key={game.id}
          fresh={game.id === freshGame}
          phone={phone}
          active={active}
          menu={menu}
          sharing={shareOpen}
          onShare={() => setShareOpen(true)}
          onCloseShare={() => setShareOpen(false)}
          game={game}
          setGame={setGame}
          engine={ready ? engine : null}
          settings={settings}
          onRematch={() => start(game.setup, game.practice ? { fen: game.startFen, color: game.color, from: game.practice.from } : undefined)}
          onNewGame={() => {
            clearLiveGame()
            setGame(null)
          }}
          onReview={() => openGame(game, { review: true })}
          onAnalyse={() => openGame(game, { engine: true })}
        />
      ) : view === 'coach' ? (
        <CoachSetupView setup={coachSetup} onChange={setCoachSetup} onStart={(s) => swapPlay(() => startCoach(s))} nut={nut} phone={phone} />
      ) : (
        <SetupView
          setup={setup}
          onChange={setSetup}
          onStart={() => start(setup)}
          gear={gear}
          nut={nut}
          view={view}
          online={onlineSetup}
          onOnline={setOnlineSetup}
          searching={searching?.since ?? (view === 'friend' ? (invite.game?.startedAt ?? null) : null)}
          waitingFor={searching?.friend ?? (view === 'friend' ? (invite.game?.invited ?? null) : null)}
          invite={view === 'friend' && !searching ? invite.game : null}
          note={onlineNote ?? (view === 'friend' ? invite.note : null)}
          onFind={() => void findOpponent(onlineSetup)}
          onChallenge={(who) => challengeOne(onlineSetup, who)}
          onCancel={() => (searching ? searching.ctrl.abort() : cancelInvite())}
          settings={settings}
          phone={phone}
          active={active}
        />
      )}
    </div>
  )
}

const COMPUTER_CLOCKS: ClockGroup[] = CLOCK_GROUPS.map((g) => ({ name: g.name, speed: g.name.toLowerCase() as Speed, clocks: g.settings.map((value) => ({ value, label: clockLabel(value) })) }))
const NO_CLOCK: ClockGroup = { name: 'No clock', speed: 'untimed', clocks: [{ value: 'none', label: 'Untimed' }] }
const FRIEND_CLOCK_GROUPS = FRIEND_CLOCKS.map(onlineGroup)

// A setup's title: on a phone's page bar, and on desktop.
const WAY_TITLES: Record<Exclude<PlayView, 'hub'>, string> = { online: 'New game', computer: 'New game', coach: 'Coach', friend: 'Play a friend' }
const DESKTOP_TITLES: Record<Exclude<SetupWay, 'hub'>, string> = { online: 'Play online', computer: 'Play Cassie', friend: 'Play a friend' }

/** Hands your link over: a phone's share sheet, or on a computer the clipboard. */
function SendLink({ url }: { url: string }) {
  const touch = useMediaQuery('(pointer: coarse)')
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const t = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(t)
  }, [copied])
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch {
      window.prompt('Copy this', url)
    }
  }
  const share = async () => {
    try {
      await shareLink({ text: GAME_TEXT, url })
    } catch (e) {
      // Closed without sharing. Anything else: copied instead.
      if ((e as Error)?.name !== 'AbortError') await copy()
    }
  }
  const sheet = touch && canShare()
  return (
    <button className="rv-go play-go" onClick={() => void (sheet ? share() : copy())}>
      {copied ? 'Copied' : sheet ? 'Send link' : 'Copy link'}
    </button>
  )
}

/** Who a friend's game is with: on Lichess, by their username there; here, a friend by name, or (neither) whoever opens the link. */
interface Who {
  lichess: string | null
  mate: string | null
  rated: boolean
}

/** The coach has a setup of its own (CoachSetup.tsx). */
type SetupWay = Exclude<PlayView, 'coach'>

/**
 * Before a game: on desktop the board as it will start, and beside it Play's front (the ways to play) or the setup
 * for one of them. A phone has the same front and setups, without the board.
 */
function SetupView({
  view,
  setup,
  onChange,
  onStart,
  gear,
  nut,
  online,
  onOnline,
  searching,
  waitingFor,
  invite,
  note,
  onFind,
  onChallenge,
  onCancel,
  settings,
  phone,
  active,
}: {
  view: SetupWay
  setup: PlaySetup
  onChange: (s: PlaySetup) => void
  onStart: () => void
  gear: ReactNode
  /** Board settings as a round button, for a setup's row on desktop. */
  nut: ReactNode
  online: OnlineSetup
  onOnline: (s: OnlineSetup) => void
  /** When the search for an opponent (or the wait for a friend) began, while it runs. */
  searching: number | null
  /** The friend a challenge is waiting on. */
  waitingFor: string | null
  /** Your invite to a game here, waiting. */
  invite: FriendGame | null
  note: string | null
  onFind: () => void
  onChallenge: (who: Who) => Promise<void>
  onCancel: () => void
  settings: Settings
  phone: boolean
  active: boolean
}) {
  const { link, busy, error } = useLichess()
  // Your games, for your Lichess rating on the front's Play card (kept from Home, not fetched again).
  const { games } = useMyGames({ chesscom: settings.chesscomUser, lichess: settings.lichessUser }, active && view === 'hub')
  const { status, account, username } = useAccount()
  const { friends, loaded: friendsLoaded } = useFriends()
  // A phone shows the time picked and opens the rest as a page of their own.
  const [picking, setPicking] = useState(false)
  // Cassie's times on a phone open under the time picked, as a dropdown, and close on a pick.
  const [timeOpen, setTimeOpen] = useState(false)
  // A phone's friend picker, in a sheet from the foot.
  const [friendSheet, setFriendSheet] = useState(false)
  const cassie = useCassieLine(setup)
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (searching == null) return
    const id = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(id)
  }, [searching])

  const linked = Boolean(link && canPlay(link))
  // Challenges to you, from friends or anyone else on Lichess: accept one and its game starts here.
  const { incoming, answering } = useChallenges()
  // What's in the panel scrolls with Home's thin handle beside it, no scrollbar.
  const bodyRef = useRef<HTMLDivElement>(null)
  const challenger = incoming[0]

  const isComputer = view === 'computer'
  const onlineSetupShown = !isComputer && view !== 'hub'
  const isFriend = view === 'friend'
  const level = levelInfo(setup.level)
  const side = isComputer ? setup.color : isFriend ? online.color : 'random'
  const orientation: Color = side === 'black' ? 'black' : 'white'
  const groups = isComputer ? COMPUTER_CLOCKS : isFriend ? FRIEND_CLOCK_GROUPS : ONLINE_CLOCK_GROUPS
  const clock: string = isComputer ? setup.clock : isFriend ? online.friendClock : online.clock
  const chosen = groups.flatMap((g) => g.clocks.map((c) => ({ ...c, group: g.name }))).find((c) => c.value === clock)
  // Both clocks start on the time picked: online times are minutes, the computer's are seconds.
  const seconds = view === 'hub' || clock === 'none' ? null : Number(clock.split('+')[0]) * (isComputer ? 1 : 60)
  const face = seconds == null ? undefined : <span className="player-clock">{formatClockFace(seconds)}</span>
  const pick = (value: string) => {
    if (isComputer) onChange({ ...setup, clock: value as ClockSetting })
    else if (isFriend) onOnline({ ...online, friendClock: value as FriendClock })
    else onOnline({ ...online, clock: value as OnlineClock })
    setPicking(false)
  }
  const busyNow = searching != null
  const picker = <ClockPicker groups={groups} value={clock} onPick={pick} untimed={isComputer} disabled={busyNow} />
  // (`now` can be from before the search began, until its first tick.)
  const waited = searching == null ? 0 : Math.max(0, Math.floor((now - searching) / 1000))
  const onlineRule = isFriend ? 'Lichess doesn’t let apps like Rookahead play bullet.' : 'Lichess lets apps like Rookahead play rapid and classical only, or blitz with a friend.'
  const playersOnline = useLichessOnline(active && view === 'online' && !phone)
  const timeRule = isComputer ? 'Minutes each + seconds added a move.' : `Minutes each + seconds added a move. ${onlineRule}`
  // Who it's with: a friend, a Lichess username, or neither: whoever opens your link. Casual games are played here;
  // a rated one, and anyone known only by their name on Lichess, is played there.
  const mates = friends.filter((f) => f.status === 'accepted')
  const mate = mates.find((f) => f.username === online.mate)
  const mateName = mate || !friendsLoaded ? online.mate : ''
  const typed = mateName ? '' : online.friend.trim()
  const friendName = mateName || typed
  const byLink = isFriend && !friendName
  const canRate = !isFriend || Boolean(typed) || Boolean(mate?.lichess && linked)
  const rated = !isFriend || typed ? online.rated : canRate && online.friendRated
  const setRated = (next: boolean) => onOnline(!isFriend || typed ? { ...online, rated: next } : { ...online, friendRated: next })
  const onLichess = !isFriend || Boolean(typed) || rated
  const pickWho = (who: { mate?: string; friend?: string }) => onOnline({ ...online, mate: '', friend: '', ...who })
  // Making the game takes a moment: one press makes one.
  const [making, setMaking] = useState(false)
  const challenge = () => {
    setMaking(true)
    void onChallenge({ lichess: onLichess ? typed || (mate?.lichess ?? null) : null, mate: mateName || null, rated }).finally(() => setMaking(false))
  }

  const opponentName = isComputer
    ? `Cassie · Level ${level.level}`
    : isFriend
      ? friendName || 'Your friend'
      : view === 'online'
        ? 'Your opponent'
        : 'Opponent'
  const opponent = (
    <PlayerBar
      color={other(orientation)}
      name={opponentName}
      rating={isComputer ? String(level.rating) : undefined}
      face={isComputer ? <CassieStage level={level.level} /> : undefined}
      avatar={isFriend && mateName ? <Face url={mate?.avatarUrl} name={mateName} /> : isFriend && friendName ? undefined : '?'}
      captured={[]}
      advantage={0}
      clock={face}
    />
  )
  const lichessYou = !isComputer && view !== 'hub' && onLichess && link
  const you = (
    <PlayerBar
      color={orientation}
      name={lichessYou ? link.username : (username ?? 'You')}
      avatar={username && !lichessYou ? <AvatarFace account={account} /> : undefined}
      captured={[]}
      advantage={0}
      clock={face}
    />
  )

  const colourField = (value: Side | 'random', onPick: (c: Side | 'random') => void) => (
    <div className="setup-field">
      <h3 className="setup-label" id="colour-label">
        You play
      </h3>
      <div className="setup-tiles colour-tiles" role="radiogroup" aria-labelledby="colour-label">
        {(['white', 'random', 'black'] as const).map((c) => (
          <button key={c} role="radio" aria-checked={value === c} className={`setup-tile ${value === c ? 'active' : ''}`} disabled={busyNow} onClick={() => onPick(c)}>
            {c === 'random' ? 'Random' : c === 'white' ? 'White' : 'Black'}
          </button>
        ))}
      </div>
    </div>
  )
  const timeButton = (
    <button
      className={`setup-time ${timeOpen ? 'open' : ''}`}
      aria-haspopup={isComputer ? undefined : 'dialog'}
      aria-expanded={isComputer ? timeOpen : undefined}
      disabled={busyNow}
      onClick={() => (isComputer ? setTimeOpen(!timeOpen) : setPicking(true))}
    >
      <strong>{chosen?.label ?? 'Untimed'}</strong>
      <span>{chosen?.group ?? 'No clock'}</span>
      <svg className="line-icon" viewBox="0 0 24 24" aria-hidden>
        <path d="M6 9l6 6 6-6" />
      </svg>
    </button>
  )
  const timeField = (
    <div className="setup-field">
      <h3 className="setup-label">Time</h3>
      {timeButton}
    </div>
  )
  const ratedField = (
    <label className="online-rated">
      <span>Rated</span>
      <span className="switch">
        <input type="checkbox" role="switch" checked={rated} disabled={busyNow} onChange={() => setRated(!rated)} />
        <span className="switch-track" />
      </span>
    </label>
  )
  const takeChosen = () => {
    const who = takeFriendAsk()
    if (who) pickWho(who)
  }
  const opponentRow = <OpponentRow name={friendName} mate={Boolean(mateName)} avatarUrl={mate?.avatarUrl ?? null} onChosen={takeChosen} />
  // A challenge to you, at the top of whatever's showing.
  const challengeCard = challenger && (
    <div className="setup-challenge" role="status">
      <p>
        <span>
          <strong>{challengerName(challenger, friends)}</strong> challenges you
        </span>
        {challenger.playable ? (
          <span className="muted">{[challenger.clock ?? 'No clock', challenger.rated ? 'Rated' : 'Casual'].join(' · ')}</span>
        ) : (
          <span className="muted">Rookahead can’t play this one: it takes standard chess, blitz or slower.</span>
        )}
      </p>
      <div className="setup-challenge-actions">
        {challenger.playable ? (
          <button className="btn accent-btn small" disabled={answering != null} onClick={() => void answerChallenge(challenger.id, true)}>
            Accept
          </button>
        ) : (
          <a className="btn ghost small" href={`https://lichess.org/${challenger.id}`} target="_blank" rel="noreferrer">
            Open on Lichess
          </a>
        )}
        <button className="btn ghost small" disabled={answering != null} onClick={() => void answerChallenge(challenger.id, false)}>
          Decline
        </button>
      </div>
    </div>
  )

  const needsLichess = onlineSetupShown && !linked && onLichess
  const needsAccount = byLink && status === 'guest'
  const needsText = link
    ? 'One more step: allow Rookahead to play games for your Lichess account. It’s one tap on Lichess.'
    : isFriend
      ? 'A game with someone on Lichess is played there, through your own account.'
      : 'Real players, through your Lichess account. Rated games count for your Lichess rating, the one on your profile.'
  // Play's front: cards straight on the page, no panel round them, Play online at the time you last picked one press
  // away. A phone's are Home's right column.
  const front = phone ? <HomePanel active={active} games={games} page /> : <PlayFront active={active} games={games} />
  // While it looks (or waits on a friend) the choices are gone: the panel is the search, what it's for and how long
  // it has run. They come back when it ends.
  const searchFor = [chosen?.group, rated ? 'Rated' : 'Casual', isFriend && online.color !== 'random' ? `You play ${online.color === 'white' ? 'White' : 'Black'}` : null].filter(Boolean).join(' · ')
  const search = (
    <div className="setup-search">
      <span className="player-avatar setup-search-rook" aria-hidden>
        <SearchingRook />
      </span>
      <div className="setup-search-lines" role="status">
        <h3>{waitingFor ? `Waiting for ${waitingFor}` : `Looking for a ${timeText(online.clock)} game`}</h3>
        <p className="muted">{waitingFor ? `${timeText(clock)} · ${searchFor}` : searchFor}</p>
      </div>
      <span className="setup-search-time" role="timer" aria-label="Time waited">
        {Math.floor(waited / 60)}:{String(waited % 60).padStart(2, '0')}
      </span>
      <p className="setup-search-note muted">
        {waitingFor ? `The game starts when ${waitingFor} accepts, on Lichess or on Rookahead.` : `A real player near your rating, on Lichess as ${link?.username}.`}
      </p>
    </div>
  )
  const levelSlider = (
    <StepSlider
      label="Level"
      steps={LEVELS.map((l) => `Level ${l.level} (${l.rating})`)}
      value={LEVELS.findIndex((l) => l.level === level.level)}
      onPick={(i) => onChange({ ...setup, level: LEVELS[i].level })}
    />
  )
  const body =
    busyNow ? (
      search
    ) : view === 'hub' ? (
      front
    ) : needsLichess && !isFriend ? (
      <p className="muted">{needsText}</p>
    ) : isComputer ? (
      <>
        <div className="setup-field">
          <div className="setup-readout">
            <h3 className="setup-label" id="level-label">
              Level
            </h3>
            <span>
              {level.level} ({level.rating})
            </span>
          </div>
          {levelSlider}
        </div>
        {colourField(setup.color, (c) => onChange({ ...setup, color: c }))}
        {timeField}
      </>
    ) : isFriend ? (
      <>
        <div className="setup-field">
          <h3 className="setup-label">Opponent</h3>
          {opponentRow}
        </div>
        {colourField(online.color, (c) => onOnline({ ...online, color: c }))}
        {timeField}
        {ratedField}
      </>
    ) : (
      <>
        <p className="muted">
          Real players on Lichess, as <b>{link?.username}</b>. No engine while you play: that’s Lichess’s rule.
        </p>
        {timeField}
        {ratedField}
      </>
    )

  const foot =
    view === 'hub' ? null : isComputer ? (
      <>
        <p className="muted">Takebacks and hints allowed. Saved to My recent games.</p>
        <button className="btn accent-btn" onClick={onStart}>
          Start game
        </button>
      </>
    ) : needsLichess ? (
      <>
        <button className="btn accent-btn" disabled={busy} onClick={() => void connectLichess()}>
          {busy ? 'Connecting…' : link ? 'Allow on Lichess' : 'Connect Lichess'}
        </button>
        {error && <p className="form-error">{error}</p>}
      </>
    ) : (
      <>
        {busyNow ? (
          // The panel above is the search: here there's only the way out.
          <button className="btn ghost" onClick={onCancel}>
            {waitingFor ? `Cancel the challenge to ${waitingFor}` : 'Cancel search'}
          </button>
        ) : (
          <button className="btn accent-btn" disabled={making} onClick={isFriend ? challenge : onFind}>
            {isFriend ? 'Send challenge' : 'Find an opponent'}
          </button>
        )}
        {note && <p className="form-error">{note}</p>}
      </>
    )

  // Desktop's setups, in Analysis's frame: the main button level with the board's top, and one card of choices. While
  // it looks for someone (or waits on a friend), the board shows the search and the card what it's for and how long.
  const times = isComputer ? (
    <TimeRows groups={[...COMPUTER_CLOCKS, NO_CLOCK]} value={clock} onPick={pick} />
  ) : (
    <OnlineTime groups={groups} value={clock} onPick={pick} rated={rated} onRated={canRate ? setRated : undefined} />
  )
  const field = (label: string, control: ReactNode) => (
    <div className="play-field">
      <h3>{label}</h3>
      {control}
    </div>
  )
  const problem = needsLichess ? error : !isComputer && !busyNow ? note : null
  // Your link, once it's made: a phone hands it to the app you choose, a computer copies it.
  const linkInvite = invite && !invite.invited ? invite : null
  const mainAction = linkInvite ? (
    <>
      <QuietAction label="Cancel" onClick={onCancel} />
      <SendLink url={gameUrl(linkInvite.id)} />
    </>
  ) : busyNow ? (
    <QuietAction label="Cancel" onClick={onCancel} />
  ) : needsAccount ? (
    <MainAction label="Sign up" onClick={() => openAccountPage('signup')} />
  ) : isComputer ? (
    <MainAction label="Start game" onClick={onStart} />
  ) : needsLichess ? (
    <MainAction label={busy ? 'Connecting…' : link ? 'Allow on Lichess' : 'Connect Lichess'} onClick={() => void connectLichess()} disabled={busy} />
  ) : (
    <MainAction label={byLink ? 'Create link' : isFriend ? 'Challenge' : 'Find a game'} onClick={isFriend ? challenge : onFind} disabled={making} />
  )
  // Cassie herself, over her level: she floats, and grows into the level picked as the slider moves.
  // What she says sits over her head: a line for her level, a word on what you pick, another line when she's tapped.
  const cassieHero = (
    <div className="cassie-hero">
      <button className="cassie-tap" onClick={cassie.tap} aria-label="Talk to Cassie">
        <CassieStage level={level.level} happy={cassie.happy} float>
          <span className="cassie-says">
            <span className="sr-only" aria-live="polite">
              {cassie.text}
            </span>
            <TypedLine text={cassie.text} />
          </span>
        </CassieStage>
      </button>
      <h2>Cassie</h2>
      <p className="cassie-level">
        Level {level.level} · {level.rating}
      </p>
    </div>
  )
  const needs = needsLichess ? needsText : needsAccount ? 'You need a free account to send a link. Your friend doesn’t.' : null
  const choices = needsLichess && !isFriend ? (
    <p>{needsText}</p>
  ) : isComputer ? (
    <>
      <div className="play-field">
        <h3 className="play-readout">
          Level
          <span>
            {level.level} ({level.rating})
          </span>
        </h3>
        {levelSlider}
      </div>
      {field('You play', <SidePicker value={setup.color} onPick={(color) => onChange({ ...setup, color })} />)}
      {field('Time', times)}
    </>
  ) : isFriend ? (
    <>
      {field('Opponent', opponentRow)}
      {field('You play', <SidePicker value={online.color} onPick={(color) => onOnline({ ...online, color })} />)}
      {field('Time', times)}
      {needs && <p>{needs}</p>}
    </>
  ) : (
    <>
      <p className="play-online-now">
        <i aria-hidden />
        {playersOnline != null ? `${playersOnline.toLocaleString('en-US')} players online` : `Real players, as ${link?.username}`}
      </p>
      {times}
      <p className="play-by">
        <LichessLogo />
        Powered by Lichess
      </p>
    </>
  )
  const desktopSetup = (way: Exclude<SetupWay, 'hub'>) => (
    <div className="an">
      <div className="an-top">
        {!busyNow && (
          <Link to="/" className="icon-btn rp-round an-back" aria-label="Back to Home" title="Back to Home">
            <NavIcon name="back" />
          </Link>
        )}
        <h1 className={way === 'computer' ? 'sr-only' : 'rv-title'}>{DESKTOP_TITLES[way]}</h1>
        <span className="an-end" />
        {nut}
      </div>
      <div className="rv-start">{mainAction}</div>
      <div className="an-cards">
        {challengeCard}
        {busyNow ? (
          <section className="an-card play-search" role="status">
            <div className="rv-said">
              <strong>{[chosen?.group, chosen?.label ?? clock].filter(Boolean).join(' ')}</strong>
              <p>{[rated ? 'Rated' : 'Casual', isFriend && online.color !== 'random' ? `you play ${online.color === 'white' ? 'White' : 'Black'}` : null].filter(Boolean).join(' · ')}</p>
              {linkInvite ? <p className="play-link">{gameUrl(linkInvite.id).replace(/^https?:\/\//, '')}</p> : waitingFor && <p>The game starts when {waitingFor} accepts{invite ? '' : ', on Lichess or on Rookahead'}.</p>}
            </div>
            <b role="timer" aria-label="Time waited">
              {Math.floor(waited / 60)}:{String(waited % 60).padStart(2, '0')}
            </b>
          </section>
        ) : (
          <section className="an-card play-setup">
            <ScrollArea label={DESKTOP_TITLES[way]}>
              <div className="play-setup-in">
                {choices}
                {problem && <p className="form-error">{problem}</p>}
              </div>
            </ScrollArea>
          </section>
        )}
      </div>
    </div>
  )

  // A phone's choices for a friend, two rows under the board: who (a sheet with the username and your friends) and
  // which side, then the time and Rated as Play online has them.
  const SIDES = ['random', 'white', 'black'] as const
  const sideName = (c: Side | 'random') => (c === 'random' ? 'Random' : c === 'white' ? 'White' : 'Black')
  const nextSide = SIDES[(SIDES.indexOf(online.color) + 1) % SIDES.length]
  const pickFriend = (who: { mate?: string }) => {
    pickWho(who)
    setFriendSheet(false)
  }
  const friendRows = (
    <div className="friend-rows">
      <div className="play-times-top">
        <button className="play-time friend-who" aria-label={`Who: ${friendName || 'Invite by link'}. Change`} onClick={() => setFriendSheet(true)}>
          <span className="friend-face" aria-hidden>
            {mateName ? <Face url={mate?.avatarUrl} name={mateName} /> : friendName ? friendName[0].toUpperCase() : LINK}
          </span>
          <strong>{friendName || 'Invite by link'}</strong>
          <svg className="play-time-chevron" viewBox="0 0 24 24" aria-hidden>
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>
        <button className="play-rated friend-side" aria-label={`You play ${sideName(online.color)}. Change to ${sideName(nextSide)}`} onClick={() => onOnline({ ...online, color: nextSide })}>
          <i className={`play-disc ${online.color}`} aria-hidden />
          {sideName(online.color)}
        </button>
      </div>
      {times}
      {friendSheet && (
        <Sheet bottom title="Play a friend" onClose={() => setFriendSheet(false)}>
          <div className="friend-sheet">
            <div className="friend-list">
              <button className={`friend-row ${byLink ? 'on' : ''}`} onClick={() => pickFriend({})}>
                <span className="friend-face" aria-hidden>
                  {LINK}
                </span>
                <span>
                  <strong>Invite by link</strong>
                </span>
              </button>
              {mates.map((f) => (
                <button key={f.id} className={`friend-row ${mateName === f.username ? 'on' : ''}`} onClick={() => pickFriend({ mate: f.username })}>
                  <span className="friend-face" aria-hidden>
                    <Face url={f.avatarUrl} name={f.username} />
                  </span>
                  <span>
                    <strong>{f.username}</strong>
                  </span>
                </button>
              ))}
            </div>
            <form
              className="online-chat-form"
              onSubmit={(e) => {
                e.preventDefault()
                if (friendName) setFriendSheet(false)
              }}
            >
              <input
                id="friend-name"
                className="setup-input"
                value={typed}
                placeholder="Or a Lichess username"
                aria-label="Their Lichess username"
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                onChange={(e) => pickWho({ friend: e.target.value.replace(/\s/g, '') })}
              />
              <button className="online-chat-send" disabled={!typed} aria-label="Done">
                <svg viewBox="0 0 24 24" aria-hidden>
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
              </button>
            </form>
          </div>
        </Sheet>
      )}
    </div>
  )

  // Play online on a phone: desktop's page in one column, in a game's frame. The opponent's place and the board over
  // the card with the time and Rated, then Find a game; while it looks, the board blurs under the search's piece and
  // the card says what it's looking for and for how long, over Cancel.
  if (phone && (view === 'online' || isFriend) && !picking)
    return (
      <>
        <div className="cassie-top">
          {busyNow ? (
            <BackButton onClick={onCancel} />
          ) : (
            <Link to="/play" className="icon-btn rp-round an-back" aria-label="Back to the ways to play" title="Back to the ways to play">
              <NavIcon name="back" />
            </Link>
          )}
          <Link to="/" className="page-header-home cassie-logo" aria-label="Rookahead home">
            <RookLogo />
            <StackedWordmark />
          </Link>
          <span className="an-end" />
          {nut}
        </div>
        <main className="play-layout play-game online-setup-phone">
          <section className="play-board">
            {opponent}
            <div className={`cassie-board play-seek ${busyNow ? 'on' : ''}`}>
              <Board fen={DEFAULT_POSITION} orientation={orientation} shapes={NO_SHAPES} theme={settings.boardTheme} coordinates={settings.coordinates} onMove={noMove} viewOnly />
              {busyNow && (
                <div className="play-seek-over">
                  <PieceMorph />
                  <p role="status">{waitingFor || linkInvite ? `Waiting for ${waitingFor ?? 'your friend'}…` : 'Looking for an opponent…'}</p>
                </div>
              )}
            </div>
            {you}
          </section>
          <aside className="panel play-panel">
            <div className={`an coach-phone cassie-phone online-setup ${isFriend ? 'friend' : ''}`}>
              <div className="an-cards">
                {challengeCard}
                {busyNow ? (
                  <section className="an-card play-search" role="status">
                    <div className="rv-said">
                      <strong>{[chosen?.group, chosen?.label ?? clock].filter(Boolean).join(' ')}</strong>
                      <p>{[rated ? 'Rated' : 'Casual', isFriend && online.color !== 'random' ? `you play ${online.color === 'white' ? 'White' : 'Black'}` : null].filter(Boolean).join(' · ')}</p>
                      {linkInvite ? <p className="play-link">{gameUrl(linkInvite.id).replace(/^https?:\/\//, '')}</p> : waitingFor && <p>The game starts when {waitingFor} accepts{invite ? '' : ', on Lichess or on Rookahead'}.</p>}
                    </div>
                    <b role="timer" aria-label="Time waited">
                      {Math.floor(waited / 60)}:{String(waited % 60).padStart(2, '0')}
                    </b>
                  </section>
                ) : (
                  <section className="an-card play-setup">
                    <div className="play-setup-in">
                      {isFriend ? friendRows : choices}
                      {isFriend && needs && <p>{needs}</p>}
                      {problem && <p className="form-error">{problem}</p>}
                    </div>
                  </section>
                )}
              </div>
              <div className="rv-start">{mainAction}</div>
            </div>
          </aside>
        </main>
      </>
    )

  return (
    <>
    {/* A phone's top on Cassie's setup, as on the coach's: Back, the logo, Board settings. */}
    {phone && isComputer && !picking && <CoachTop>{nut}</CoachTop>}
    <main className={`play-layout play-new ${view === 'hub' ? 'play-hub' : ''}`}>
      {/* A phone has no room for both: the choices come first, all on one screen, and the board arrives with the game. */}
      {/* Against Cassie, no board: Cassie herself, where it would be. */}
      {!phone && isComputer && <section className="play-board cassie-room">{cassieHero}</section>}
      {!phone && !isComputer && (
        <section className="play-board">
          {opponent}
          <div className={`play-seek ${busyNow ? 'on' : ''}`}>
            <Board fen={DEFAULT_POSITION} orientation={orientation} shapes={NO_SHAPES} theme={settings.boardTheme} coordinates={settings.coordinates} onMove={noMove} viewOnly />
            {busyNow && (
              <div className="play-seek-over">
                <PieceMorph />
                <p role="status">{waitingFor || linkInvite ? `Waiting for ${waitingFor ?? 'your friend'}…` : 'Looking for an opponent…'}</p>
              </div>
            )}
          </div>
          {you}
        </section>
      )}

      <aside className="panel play-panel">
        <div className={`panel-card setup-panel ${(!phone && view !== 'hub') || (isComputer && !picking) ? 'play-setup-panel' : ''}`}>
          {!phone && view !== 'hub' ? (
            desktopSetup(view)
          ) : isComputer && !picking ? (
            // A phone's: desktop's card in one column, Cassie over it, and Start game under it.
            <div className="an cassie-setup">
              {cassieHero}
              <div className="an-cards">
                <section className="an-card play-setup">
                  <div className="play-setup-in">
                    <div className="play-field">
                      <h3 className="play-readout">
                        Level
                        <span>
                          {level.level} ({level.rating})
                        </span>
                      </h3>
                      {levelSlider}
                    </div>
                    {field('You play', <SidePicker value={setup.color} onPick={(color) => onChange({ ...setup, color })} />)}
                    {field(
                      'Time',
                      <>
                        {timeButton}
                        {/* Slides open and shut; it stays open on a pick, to try another. */}
                        <div className={`time-drop ${timeOpen ? 'open' : ''}`} inert={!timeOpen}>
                          <div>{times}</div>
                        </div>
                      </>,
                    )}
                  </div>
                </section>
              </div>
              <div className="rv-start">{mainAction}</div>
            </div>
          ) : phone && picking ? (
            <div className="setup-body setup-pick">
              <div className="setup-head setup-back">
                <button className="icon-btn" onClick={() => setPicking(false)} aria-label="Back">
                  <NavIcon name="back" />
                </button>
                <h2>Time</h2>
              </div>
              <p className="muted">{timeRule}</p>
              {picker}
              {!isComputer && ratedField}
            </div>
          ) : (
            // The card stays put while what's in it slides across between Play's front and a setup (index.css).
            <div className="setup-slide">
              {/* Desktop's front has no title: only Board settings, in its corner. */}
              {!phone && <div className="play-hub-top">{gear}</div>}
              {phone && view === 'hub' && (
                <header className="play-sheet-top">
                  <h1>Play</h1>
                  <button className="icon-btn" onClick={() => goBack('/')} aria-label="Close">
                    <svg viewBox="0 0 24 24" aria-hidden>
                      <path d="M5 5l14 14M19 5L5 19" />
                    </svg>
                  </button>
                </header>
              )}
              <div ref={bodyRef} className="setup-body">
                {challengeCard}
                {body}
              </div>
              {foot && <div className="setup-foot">{foot}</div>}
            </div>
          )}
        </div>
      </aside>
      {!phone && view === 'hub' && <ScrollHandle target={bodyRef} />}
    </main>
    </>
  )
}

const NO_SHAPES: DrawShape[] = []
const noMove = () => {}

/** A search that Lichess ends sooner than this, ms, with no game, was ended by Lichess (often a time-out). */
const QUICK_END_MS = 8000
const TIMED_OUT = 'If you’ve aborted several games lately, Lichess times you out from playing for a few minutes: lichess.org shows how long.'

/** A phone's picture of the search: the Rookahead rook, looking left and right for someone to play. */
function SearchingRook() {
  return (
    // Its head and shoulders, peeking up from the tile's foot, so the eyes read at an avatar's size.
    <svg className="searching-rook" viewBox="10 2 100 100" aria-hidden>
      <path className="searching-rook-body" d={ROOK_PATH} />
      <g className="searching-rook-eyes">
        <ellipse cx="47" cy="60" rx="7" ry="9" />
        <ellipse cx="73" cy="60" rx="7" ry="9" />
      </g>
    </svg>
  )
}

/** A phone's times: a section a speed, and no clock at all against the computer. */
function ClockPicker({ groups, value, onPick, untimed, disabled }: { groups: ClockGroup[]; value: string; onPick: (value: string) => void; untimed: boolean; disabled: boolean }) {
  const tile = (v: string, label: string) => (
    <button key={v} role="radio" aria-checked={value === v} className={`setup-tile ${value === v ? 'active' : ''}`} disabled={disabled} onClick={() => onPick(v)}>
      {label}
    </button>
  )
  return (
    <div className="clock-groups" role="radiogroup" aria-label="Time">
      {groups.map((g) => (
        <div key={g.name} className="setup-field">
          <h3 className="setup-label">{g.name}</h3>
          <div className="setup-tiles clock-tiles">{g.clocks.map((c) => tile(c.value, c.label))}</div>
        </div>
      ))}
      {untimed && (
        <div className="setup-field">
          <h3 className="setup-label">No clock</h3>
          <div className="setup-tiles untimed-tile">{tile('none', 'Untimed')}</div>
        </div>
      )}
    </div>
  )
}

interface GameViewProps {
  game: LiveGame
  setGame: (update: (g: LiveGame | null) => LiveGame | null) => void
  engine: ReturnType<typeof useEngine>['engine']
  settings: Settings
  onRematch: () => void
  onNewGame: () => void
  onReview: () => void
  /** The finished game on the Analysis board. */
  onAnalyse: () => void
  /** Play is the page showing: the arrow keys step through the moves. */
  active: boolean
  /** The gear with the game's tools (Play's `menu`), in the panel's heading. */
  menu: (tools: Tool[]) => ReactNode
  /** Share was clicked: show the share dialog for this game. */
  sharing: boolean
  onShare: () => void
  onCloseShare: () => void
  /** Phones: Board settings are in the page header, and the moves are a strip. */
  phone: boolean
  /** Just started here: the players meet over the board first. */
  fresh: boolean
}

function GameView({ game, setGame, engine, settings, onRematch, onNewGame, onReview, onAnalyse, active, menu, sharing, onShare, onCloseShare, phone, fresh }: GameViewProps) {
  const level = levelInfo(game.setup.level)
  const { tree, line } = useMemo(() => {
    const t = addLine(createTree(game.startFen), ROOT_ID, game.moves, game.clocks).tree
    return { tree: t, line: mainline(t) }
  }, [game.startFen, game.moves, game.clocks])
  // How long each move took, beside it in the list (timed games only).
  const spent = useMemo(() => {
    if (!game.clocks) return undefined
    const t = timeSpent(tree, { TimeControl: game.setup.clock })
    return Object.keys(t).length ? t : undefined
  }, [tree, game.clocks, game.setup.clock])
  const node = line[line.length - 1]
  const turn = turnOf(node.fen)
  const yourTurn = !game.outcome && turn === game.color
  const [now, setNow] = useState(Date.now)
  const [hint, setHint] = useState<{ ply: number; uci: string } | null>(null)
  const [, setThinking] = useState(false)
  // Cassie's answer to a draw offer, for a moment: in her own words under the moves on desktop, as a status line on a phone.
  const [notice, setNotice] = useState<{ status: string; words: string } | null>(null)
  // Which ending is waiting for its confirmation dialog.
  const [confirming, setConfirming] = useState<'abort' | 'resign' | null>(null)
  const busy = useRef<AbortController | null>(null)

  // A new game opens with you and the computer face to face over the board, with the start clank, as online games do.
  // The computer waits for it to clear before its first move (the clocks start then too, see start()).
  const [intro, setIntro] = useState(fresh)
  const introShown = intro && game.moves.length === 0 && !game.outcome
  useEffect(() => {
    if (!introShown) return
    playSound('start', settings.soundVolume)
    const t = setTimeout(() => setIntro(false), INTRO_MS)
    return () => clearTimeout(t)
    // Only the intro starting plays it, not a change of volume during it.
  }, [introShown])

  // Looking back through the game: the ply on show, or null for the live position. Any new move
  // (or a takeback) returns to live, as does stepping past the last move.
  const [viewPly, setViewPly] = useState<number | null>(null)
  const [seenMoves, setSeenMoves] = useState(game.moves.length)
  if (seenMoves !== game.moves.length) {
    setSeenMoves(game.moves.length)
    setViewPly(null)
  }
  const lastPly = line.length - 1
  const shownPly = viewPly ?? lastPly
  const shown = line[shownPly]
  const showPly = useCallback((ply: number) => setViewPly(ply >= lastPly ? null : Math.max(0, ply)), [lastPly])
  const [flipped, setFlipped] = useState(false)
  const orientation = flipped ? other(game.color) : game.color
  const { focused, toggleFocus } = useFocus(active, phone)
  useAwake(active && !game.outcome, game.clock ? undefined : LEFT_ALONE_MS)
  const gear = menu(boardTools({ onShare, canShare: game.moves.length > 0, focused, onFocus: toggleFocus, onFlip: () => setFlipped((f) => !f), phone }))

  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select, dialog[open]') || e.metaKey || e.ctrlKey || e.altKey) return
      const actions: Record<string, () => void> = {
        ArrowLeft: () => showPly(shownPly - 1),
        ArrowRight: () => showPly(shownPly + 1),
        ArrowUp: () => showPly(0),
        Home: () => showPly(0),
        ArrowDown: () => showPly(lastPly),
        End: () => showPly(lastPly),
        f: () => setFlipped((f) => !f),
        Escape: () => {
          if (focused) toggleFocus()
        },
      }
      const action = actions[e.key]
      if (action) {
        e.preventDefault()
        action()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active, showPly, shownPly, lastPly, focused])

  /** Plays a move for whoever is to move, pressing the clock and checking for the end. */
  const play = useCallback(
    (uci: string) =>
      setGame((g) => {
        if (!g || g.outcome) return g
        const at = Date.now()
        const moves = [...g.moves, uci]
        const mover: Color = g.moves.length % 2 === 0 ? turnOf(g.startFen) : other(turnOf(g.startFen))
        const outcome = outcomeOf(g.startFen, moves)
        let clock = g.clock && press(g.clock, mover, at)
        // The mover's clock as the move leaves it, kept in step with the moves (a game from before this was kept has none).
        const before = g.clocks ?? (g.moves.length ? undefined : [])
        const clocks = clock && before ? [...before, Math.round(clock[mover] / 100) / 10] : undefined
        if (clock && outcome) clock = pause(clock, at)
        return { ...g, moves, clocks, clock, outcome }
      }),
    [setGame],
  )

  const end = useCallback(
    (outcome: Outcome) =>
      setGame((g) => {
        if (!g || g.outcome) return g
        return { ...g, outcome, clock: g.clock && pause(g.clock, Date.now()) }
      }),
    [setGame],
  )

  // Save the game in progress after every change; write it to the games list (once) when it ends.
  const savedGame = useRef(game.saved)
  useEffect(() => {
    const snapshot = game.clock && !game.outcome ? { ...game, clock: pause(game.clock, Date.now()) } : game
    // Practice from a position isn't a game of yours: nothing saved or counted.
    if (game.outcome && !savedGame.current && game.practice) savedGame.current = true
    if (game.outcome && !savedGame.current) {
      savedGame.current = true
      saveFinished(game)
    }
    saveLiveGame({ ...snapshot, saved: savedGame.current })
  }, [game])

  // The clock as of now, for capping the computer's thinking pause.
  const clockRef = useRef(game.clock)
  useEffect(() => {
    clockRef.current = game.clock
  }, [game.clock])

  // The opening book, for the computer's first moves.
  const [book, setBook] = useState<OpeningBook | null>(null)
  useEffect(() => {
    void loadOpeningBook().then(setBook)
  }, [])

  // The computer's move: score every legal move, choose like a player of the level's rating would
  // (botMove.ts), then wait out a human-like pause.
  useEffect(() => {
    if (!engine || game.outcome || turn === game.color || introShown) return
    const ctrl = new AbortController()
    busy.current = ctrl
    const fen = node.fen
    const ply = game.moves.length
    const began = Date.now()
    void (async () => {
      setThinking(true)
      const clockMs = clockRef.current ? remaining(clockRef.current, turn, began) : null
      const uci = await cassieMove(engine, { fen, ply, level, book, clockMs, signal: ctrl.signal })
      if (!uci) return
      let wait = level.delay[0] + Math.random() * (level.delay[1] - level.delay[0])
      if (clockRef.current) wait = Math.min(wait, remaining(clockRef.current, turn, Date.now()) * 0.05)
      await sleep(Math.max(0, wait - (Date.now() - began)), ctrl.signal)
      if (!ctrl.signal.aborted) play(uci)
    })().finally(() => {
      if (busy.current === ctrl) {
        busy.current = null
        setThinking(false)
      }
    })
    return () => ctrl.abort()
  }, [engine, node.fen, turn, game.color, game.outcome, game.moves.length, level, book, play, introShown])

  // Clocks: tick while a timed game runs, and end it on a flag.
  useEffect(() => {
    if (!game.clock || game.outcome) return
    // Tenths show under ten seconds, so the clock ticks faster then.
    let id: ReturnType<typeof setTimeout>
    const tick = () => {
      const t = Date.now()
      setNow(t)
      const flag = flagged(game.clock!, t)
      if (flag) return end({ result: flag === 'white' ? '0-1' : '1-0', reason: 'timeout' })
      id = setTimeout(tick, remaining(game.clock!, game.clock!.running, t) < 10000 ? 100 : 250)
    }
    id = setTimeout(tick, 250)
    return () => clearTimeout(id)
  }, [game.clock, game.outcome, end])

  const takeback = () => {
    const plies = takebackPlies(game.moves.length, game.color, turnOf(game.startFen))
    if (!plies) return
    busy.current?.abort()
    setHint(null)
    setGame((g) => (g ? { ...g, moves: g.moves.slice(0, -plies), clocks: g.clocks?.slice(0, -plies), takebacks: g.takebacks + 1, clock: g.clock && { ...g.clock, running: g.color, since: Date.now() } } : g))
  }

  const showHint = async () => {
    if (!engine || !yourTurn) return
    const result = await engine.analyze({ fen: node.fen, multiPv: 1, depth: 16 })
    if (!result?.bestMove) return
    setHint({ ply: game.moves.length, uci: result.bestMove })
    setGame((g) => (g ? { ...g, hints: g.hints + 1 } : g))
  }

  const offerDraw = async () => {
    // Only on your turn: a search now would cut the computer's own search short.
    if (!engine || !yourTurn) return
    const decline = (status: string, words: string) => {
      setNotice({ status, words })
      setTimeout(() => setNotice(null), 2500)
    }
    if (game.moves.length < DRAW_AFTER_PLIES) return decline('Too early for a draw: play on a little.', 'It’s early for a draw. Let’s play on.')
    const result = await engine.analyze({ fen: node.fen, multiPv: 1, depth: 14 })
    const score = result?.lines[0]?.score
    if (!score) return
    // The search scores for White; the computer plays the other colour from you.
    const botWin = game.color === 'white' ? 100 - winPercent(score) : winPercent(score)
    if (acceptsDraw(botWin, game.moves.length, game.setup.level)) end({ result: '1/2-1/2', reason: 'agreement' })
    else decline('Cassie declines the draw.', 'No draw. I’ll play on.')
  }

  const onMove = (move: { from: string; to: string; promotion?: string }) => {
    if (!yourTurn) return
    const uci = move.from + move.to + (move.promotion ?? '')
    if (!new Chess(node.fen).moves({ verbose: true }).some((m) => m.lan === uci)) return
    setHint(null)
    play(uci)
  }

  const shapes: DrawShape[] = hint && hint.ply === game.moves.length && viewPly === null ? [{ orig: hint.uci.slice(0, 2) as Key, dest: hint.uci.slice(2, 4) as Key, brush: 'suggest' }] : []
  // The end gets its own sound, whatever ended it (a resignation or a flag too), once, as it happens.
  useMoveSounds(tree, shown, settings.soundVolume, false)
  const hadOutcome = useRef(Boolean(game.outcome))
  useEffect(() => {
    if (game.outcome && !hadOutcome.current) playSound('gameover', settings.soundVolume)
    hadOutcome.current = Boolean(game.outcome)
    // Only the outcome arriving plays it.
  }, [game.outcome])

  const material = materialState(shown.fen)
  const computerName = `Cassie · Level ${level.level}`
  // You: your username and photo once signed in (else "You" and its initial); Cassie: her face.
  const { account, username } = useAccount()
  const yourName = username ?? 'You'
  const yourFace = username ? <AvatarFace account={account} /> : undefined
  const computerFace = <CassieStage level={game.setup.level} happy={game.outcome != null && game.outcome.result !== '1/2-1/2' && (game.outcome.result === '1-0') !== (game.color === 'white')} />
  // Your time running low: your clock turns red (both do, below the game's mark) and pulses once, with a tick-tock.
  const startMs = game.setup.clock === 'none' ? 0 : Number(game.setup.clock.split('+')[0]) * 1000
  const nudging = useLowTimeNudge(game.clock && !game.outcome ? remaining(game.clock, game.color, now) : null, startMs, settings.soundVolume)
  const clockOf = (c: Color) =>
    game.clock && (
      <span
        className={`player-clock ${game.clock.running === c && !game.outcome ? 'running' : ''} ${remaining(game.clock, c, now) < lowTimeMs(startMs) ? 'low' : ''} ${c === game.color && nudging ? 'nudge' : ''}`}
      >
        {formatClockFace(remaining(game.clock, c, now) / 1000)}
      </span>
    )
  // On a phone, Cassie's bar is her talking: her face, what she says in a bubble beside it, and her name, pieces and
  // clock under it.
  const sans = useMemo(() => line.slice(1).map((n) => n.san ?? ''), [line])
  const said = useCassieTalk({ level: game.setup.level, you: game.color, sans, first: turnOf(game.startFen), takebacks: game.takebacks, hints: game.hints, result: game.outcome?.result ?? null, told: notice?.words })
  const her = other(game.color)
  // Once it's over a phone's page makes room for the review: Cassie and you in small rows, the board higher.
  const over = phone && Boolean(game.outcome)
  // When the game ends here, the board, your row and the moves slide up to their new places, and what's new rises in
  // after them (`justOver`). A game that was already over when the page opened shows its last frame at once.
  const boardSection = useRef<HTMLElement>(null)
  const stripBox = useRef<HTMLDivElement>(null)
  const lastTops = useRef<number[] | null>(null)
  const wasOver = useRef(over)
  const [justOver, setJustOver] = useState(false)
  useLayoutEffect(() => {
    const boxes = [boardSection.current, stripBox.current]
    const tops = boxes.map((el) => el?.getBoundingClientRect().top ?? 0)
    if (over && !wasOver.current && lastTops.current && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      boxes.forEach((el, i) => {
        const dy = lastTops.current![i] - tops[i]
        if (el && dy) el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 450, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' })
      })
      setJustOver(true)
    }
    if (!over) setJustOver(false)
    wasOver.current = over
    lastTops.current = tops
  })
  const talkRow = over ? (
    <div className={`player-bar cassie-done ${justOver ? 'just-over' : ''}`}>
      <span className="cassie-talk-face" aria-hidden>
        {computerFace}
      </span>
      <span className="cassie-done-who">
        <strong>{computerName}</strong>
        <span>“{said}”</span>
      </span>
      {clockOf(her)}
    </div>
  ) : (
    <div className="cassie-talk">
      <span className="cassie-talk-face" aria-hidden>
        {computerFace}
      </span>
      <div className="cassie-talk-side">
        <p className="cassie-talk-says">
          <span className="sr-only" aria-live="polite">
            {computerName}: {said}
          </span>
          <TypedLine text={said} />
        </p>
        <span className="player-material">
          <Captured pieces={material.captured[her]} color={game.color} />
          {material.advantage[her] > 0 && <span className="material-lead">+{material.advantage[her]}</span>}
        </span>
      </div>
      {clockOf(her)}
    </div>
  )
  const bar = (c: Color) => (
    <PlayerBar
      color={c}
      name={c === game.color ? yourName : computerName}
      rating={c === game.color ? undefined : String(level.rating)}
      avatar={c === game.color ? yourFace : undefined}
      face={c === game.color ? undefined : computerFace}
      captured={material.captured[c]}
      advantage={material.advantage[c]}
      clock={clockOf(c)}
    />
  )
  const face = (c: Color) =>
    c === game.color ? (
      <VsCard side="you" picture={<span className={`player-avatar ${c}`}>{yourFace ?? yourName[0]?.toUpperCase()}</span>} name={yourName} />
    ) : (
      <VsCard side="them" picture={<span className="player-face">{computerFace}</span>} name={computerName} rating={level.rating} />
    )
  const lastMove = shown.from && shown.to ? ([shown.from, shown.to] as [typeof shown.from, typeof shown.to]) : undefined
  // How the game ended, on the kings, once it's over and the final position is on the board.
  const ends = game.outcome && viewPly === null ? endMarks(shown.fen, { result: game.outcome.result, termination: game.outcome.reason }) : undefined
  const [base, increment] = game.setup.clock.split('+').map(Number)
  const pace = game.outcome ? undefined : game.setup.clock === 'none' ? null : { base, increment }
  const canTakeBack = !game.outcome && takebackPlies(game.moves.length, game.color, turnOf(game.startFen)) > 0
  // Until both sides have moved, the game can be called off instead: not saved, not counted.
  const canAbort = !game.outcome && (game.moves.length < 2 || Boolean(game.practice))

  // The opening the moves on show have reached: it stays named once the game leaves the book.
  const opening = useMemo(() => (book ? openingOf(book, line.slice(0, shownPly + 1)) : undefined), [book, line, shownPly])
  const openingText = game.practice ? 'Practice from a position · not saved' : shownPly === 0 ? 'Starting position' : opening ? opening.name : '\u00a0'

  const headers = playHeaders(gameMeta(game))

  const counts = [game.takebacks && `${game.takebacks} ${game.takebacks === 1 ? 'takeback' : 'takebacks'}`, game.hints && `${game.hints} ${game.hints === 1 ? 'hint' : 'hints'}`].filter(Boolean)
  const clockGroup = COMPUTER_CLOCKS.find((g) => g.clocks.some((c) => c.value === game.setup.clock))
  // Desktop, in Analysis's frame: the buttons level with Cassie's bar, the moves with the board, and the game's
  // actions and the move buttons with your bar. Once it's over, what to do next and how it ended come first.
  const boardEl = (
    <Board
      fen={shown.fen}
      orientation={orientation}
      lastMove={lastMove}
      shapes={shapes}
      theme={settings.boardTheme}
      coordinates={settings.coordinates}
      onMove={onMove}
      // With premoves off, the board waits for your turn.
      locked={Boolean(game.outcome) || viewPly !== null || (!settings.premoves && !yourTurn)}
      premove={settings.premoves ? game.color : undefined}
      pace={pace}
      autoQueen={settings.autoQueen}
      ends={ends}
    />
  )
  // The end card shows once: when the game has just ended, or when you come back to a finished one. Shut, or left by
  // going back through the moves, it stays shut.
  const [endShut, setEndShut] = useState(false)
  useEffect(() => {
    if (!game.outcome) setEndShut(false)
    else if (viewPly !== null) setEndShut(true)
  }, [game.outcome, viewPly])
  const resultOf = (outcome: Outcome) => (outcome.result === '1/2-1/2' ? 'draw' : (outcome.result === '1-0') === (game.color === 'white') ? 'win' : 'loss')
  const postKey = useMemo(() => (game.outcome && !game.practice ? gameKey(headers, line) : null), [game.outcome, game.practice, line])
  const postButton = postKey && <PostButton gameKey={postKey} users={{ chesscom: settings.chesscomUser, lichess: settings.lichessUser }} theme={settings.boardTheme} />
  // A phone's end of the game: a card on the dimmed board, while the last position is shown (stepping back hides it).
  const endCard = phone && game.outcome && !endShut && viewPly === null && (
    // Tapping off the card shuts it, as its ✕ does.
    <div className="cassie-end" onClick={(e) => e.target === e.currentTarget && setEndShut(true)}>
      <section className="cassie-end-card" role="status">
        <button className="icon-btn rp-round cassie-end-x" onClick={() => setEndShut(true)} aria-label="Close" title="Close">
          <svg className="line-icon" viewBox="0 0 24 24" aria-hidden>
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
        <ResultMark result={resultOf(game.outcome)} />
        <strong>{outcomeTitle(game.outcome, game.color)}</strong>
        <p>{[REASONS[game.outcome.reason], ...counts].join(' · ')}</p>
        <MainAction label="Review game" onClick={onReview} disabled={game.moves.length < 2} />
        <div className="cassie-end-two">
          <QuietAction label="New game" onClick={onNewGame} />
          <QuietAction label={game.practice ? 'Try again' : 'Rematch'} onClick={onRematch} />
        </div>
        {postButton}
      </section>
    </div>
  )
  const desktopPanel = (ph = false) => (
    // A phone has the same, less the top row (its page bar has them) and the moves.
    <div className={`an ${ph ? 'coach-phone cassie-phone' : ''} ${ph && game.outcome ? 'over' : ''} ${ph && justOver ? 'just-over' : ''}`}>
      {!ph && (
      <div className="an-top">
        {game.outcome && (
          <BackButton
            onClick={() => {
              // Leaving clears a finished game: clearing it first showed its setup for a moment on the way out.
              navigate(game.practice?.from ?? '/play')
            }}
          />
        )}
        <h1 className="rv-title">{game.practice ? 'Practice' : 'Play Cassie'}</h1>
        <span className="an-end" />
        {gear}
      </div>
      )}
      {game.outcome && !ph && (
        <OverActions>
          <QuietAction label="New game" onClick={onNewGame} />
          <QuietAction label={game.practice ? 'Try again' : 'Rematch'} onClick={onRematch} />
          <MainAction label="Review game" onClick={onReview} disabled={game.moves.length < 2} />
        </OverActions>
      )}
      <div className="an-cards">
        {game.outcome && !ph && (
          <ResultCard
            result={resultOf(game.outcome)}
            title={outcomeTitle(game.outcome, game.color)}
            detail={[REASONS[game.outcome.reason], ...counts].join(' · ')}
            post={postButton}
          />
        )}
        {!ph && (
        <section className="an-card an-moves">
          <p className="an-opening play-opening-line" title={opening ? `${opening.eco} ${opening.name}` : undefined}>
            <span>{openingText}</span>
            {!game.practice && <span>{clockGroup && game.setup.clock !== 'none' ? `${clockGroup.name} ${clockLabel(game.setup.clock)}` : 'No clock'}</span>}
          </p>
          <MoveList tree={tree} currentId={shown.id} onSelect={(id) => showPly(line.findIndex((n) => n.id === id))} report={null} times={spent} emptyText="Your moves and Cassie’s appear here." />
          <div className={notice && !game.outcome ? 'play-told' : 'sr-only'}>
            <p role="status">{game.outcome ? '' : (notice?.words ?? (yourTurn ? 'Your move' : 'Cassie is thinking…'))}</p>
          </div>
        </section>
        )}
      </div>
      {/* A phone's moves: one line over the buttons, the one on the board in view. Its room is kept before the
          first move, so the board doesn't move up when it comes. */}
      {ph && (
        <div className="cassie-strip" ref={stripBox}>
          <MoveStrip tree={tree} currentId={shown.id} onSelect={(id) => showPly(line.findIndex((n) => n.id === id))} />
        </div>
      )}
      {ph && game.outcome && (
        <button className="cassie-review" onClick={onReview} disabled={game.moves.length < 2}>
          <ResultMark result={resultOf(game.outcome)} />
          <span className="cassie-review-words">
            <strong>Review the game</strong>
            <span>{outcomeTitle(game.outcome, game.color)} {REASONS[game.outcome.reason]}</span>
          </span>
          <NavIcon name="next" />
        </button>
      )}
      <div className="an-foot">
        {game.outcome && ph ? (
          // A phone's: Rematch outlined, New game in the main blue, then the arrows (the knight is at the top).
          <>
            <QuietAction label={game.practice ? 'Try again' : 'Rematch'} onClick={onRematch} />
            <button className="rv-go cassie-new" onClick={onNewGame}>
              New game
            </button>
          </>
        ) : game.outcome ? (
          <AnalyseButton onClick={onAnalyse} disabled={game.moves.length === 0} />
        ) : (
          <>
            <RoundButton icon="takeback" label="Takeback" onClick={takeback} disabled={!canTakeBack} count={game.takebacks} />
            <RoundButton icon="hint" label="Hint" onClick={() => void showHint()} disabled={!yourTurn || !engine} count={game.hints} />
            <RoundButton icon="draw" label="Offer a draw" onClick={() => void offerDraw()} disabled={!engine || !yourTurn} />
            {canAbort ? (
              <RoundButton icon="abort" label="Abort" title="Abort: call the game off, so it isn’t saved or counted" onClick={() => setConfirming('abort')} />
            ) : (
              <RoundButton icon="resign" label="Resign" onClick={() => setConfirming('resign')} />
            )}
          </>
        )}
        <MoveSteps ply={shownPly} last={lastPly} live={viewPly === null} onShow={showPly} />
      </div>
    </div>
  )
  return (
    <>
      {/* A phone's top: Back and Board settings, round, as on Analysis (Flip and Share are in the settings). */}
      {phone && (
        <div className="cassie-top">
          <BackButton onClick={() => goBack(game.practice ? game.practice.from : '/')} />
          <Link to="/" className="page-header-home cassie-logo" aria-label="Rookahead home">
            <RookLogo />
            <StackedWordmark />
          </Link>
          <span className="an-end" />
          {over && <AnalyseButton onClick={onAnalyse} disabled={game.moves.length === 0} />}
          {gear}
        </div>
      )}
      <main className="play-layout play-game">
        {confirming === 'abort' && (
          <ConfirmDialog title="Abort this game?" confirm="Abort game" cancel="Keep playing" onConfirm={onNewGame} onClose={() => setConfirming(null)}>
            {game.practice ? 'Practice games aren’t saved or counted.' : 'It’s called off: not saved to My games and not counted as a loss.'}
          </ConfirmDialog>
        )}
        {confirming === 'resign' && (
          <ConfirmDialog
            title="Resign this game?"
            confirm="Resign"
            cancel="Keep playing"
            danger
            onConfirm={() => {
              setConfirming(null)
              end({ result: game.color === 'white' ? '0-1' : '1-0', reason: 'resignation' })
            }}
            onClose={() => setConfirming(null)}
          >
            {`Level ${game.setup.level} wins. The game is saved to My games, where you can review it.`}
          </ConfirmDialog>
        )}
        {sharing && (
          <ShareDialog
            onClose={onCloseShare}
            line={line}
            currentNode={shown}
            headers={headers}
            orientation={orientation}
            report={null}
            boardTheme={settings.boardTheme}
            getToken={() => encodeShare(toSharedGame(line, headers, orientation, null))}
          />
        )}
        {focused && (
          <FocusPlayers onLeave={toggleFocus}>
            {bar(other(orientation))}
            {bar(orientation)}
          </FocusPlayers>
        )}
        <section className="play-board" ref={boardSection}>
          {!focused && (phone ? talkRow : bar(other(orientation)))}
          {phone ? (
            <div className={`cassie-board ${introShown ? 'starting' : ''}`}>
              {boardEl}
              {introShown && (
                <div className="cassie-start" aria-hidden>
                  <PieceMorph />
                  <p>Get ready…</p>
                </div>
              )}
              {endCard}
            </div>
          ) : (
            boardEl
          )}
          {!focused && bar(phone ? game.color : orientation)}
          {introShown && !phone && (
            <div className="vs-intro" aria-hidden>
              {face(other(orientation))}
              <span className="vs-chip">VS</span>
              {face(orientation)}
            </div>
          )}
        </section>

        <aside className="panel play-panel">{desktopPanel(phone)}</aside>
      </main>
    </>
  )
}

const REASONS: Record<Outcome['reason'], string> = {
  checkmate: 'by checkmate',
  stalemate: 'by stalemate',
  'insufficient material': 'by insufficient material',
  'threefold repetition': 'by threefold repetition',
  'fifty-move rule': 'by the fifty-move rule',
  timeout: 'on time',
  resignation: 'by resignation',
  agreement: 'by agreement',
}

function outcomeTitle(outcome: Outcome, you: Color) {
  if (outcome.result === '1/2-1/2') return 'Draw'
  return (outcome.result === '1-0') === (you === 'white') ? 'You won' : 'Cassie won'
}


