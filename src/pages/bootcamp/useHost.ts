import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { connect, type Connection } from '../../lib/bootcamp/connection'
import { dropPerson, hostOf, passBoard, receive, type Effect, type Room, type Shape, type StepTo, type View } from '../../lib/bootcamp/room'
import type { Identity } from '../../lib/bootcamp/sealed'
import type { Color } from '../../lib/evaluation'
import { nameGames, onlyNew, sourceOf, type AddResult, type NewGame } from '../../lib/newGames'
import { GAMES_MAX } from '../../lib/savedGames'
import { addMove, createTree, pathTo, ROOT_ID, stepFrom, type GameTree, type MoveInput, type PgnHeaders } from '../../lib/tree'

/** A game or position lined up for the bootcamp, as it was left: its moves (tried ones too), the one on the board, what's drawn. */
export interface LessonGame {
  id: number
  name: string
  tree: GameTree
  /** A loaded game's own, for sharing it. */
  headers?: PgnHeaders
  /** What it was when it was added (newGames.ts, sourceOf); a clean board has none. */
  from?: string
  /** The side it's shown from as it's opened, when it has one. */
  orientation?: Color
  at: string
  shapes: Shape[]
}

export interface HostState {
  room: Room
  games: LessonGame[]
  /** The id of the game on the board. */
  current: number
}

/** Stepping quickly sends the board at most this often (the first at once): everyone's messages share one allowance. */
const PUBLISH_MS = 250
/** Someone whose connection drops keeps their seat this long (a refresh, a blip). */
const AWAY_MS = 15_000
/** Past these a game takes no more moves: the board couldn't be sent. */
const MOVES_MAX = 600
const NODES_MAX = 3000

function asLesson(games: NewGame[], { games: had }: HostState): LessonGame[] {
  const id = Math.max(0, ...had.map((g) => g.id)) + 1
  const named = nameGames(games, had.map((g) => g.name))
  return named.map((g, i) => ({ id: id + i, name: g.name, tree: g.tree, headers: g.headers, orientation: g.orientation, from: g.kind === 'Board' ? undefined : sourceOf(g), at: ROOT_ID, shapes: [] }))
}

export const currentGame = (s: HostState) => s.games.find((g) => g.id === s.current) ?? s.games[0]
const nodeOf = (g: LessonGame) => g.tree.nodes[g.at] ?? g.tree.nodes[ROOT_ID]

function viewOf(g: LessonGame): View {
  const path = pathTo(g.tree, nodeOf(g).id)
  return { start: path[0].fen, moves: path.slice(1).map((n) => n.uci!), more: nodeOf(g).children.length > 0, shapes: g.shapes }
}

/** The game with another of its positions on the board; what was drawn on the last one goes. */
const goTo = (g: LessonGame, id: string | null | undefined): LessonGame => (id && id !== g.at && g.tree.nodes[id] ? { ...g, at: id, shapes: [] } : g)

function play(g: LessonGame, move: MoveInput): LessonGame {
  if (Object.keys(g.tree.nodes).length >= NODES_MAX || pathTo(g.tree, nodeOf(g).id).length > MOVES_MAX) return g
  const next = addMove(g.tree, nodeOf(g).id, move)
  return next ? goTo({ ...g, tree: next.tree }, next.nodeId) : g
}

const step = (g: LessonGame, to: StepTo): LessonGame => goTo(g, stepFrom(g.tree, g.at, to))

/**
 * Hosting: the bootcamp's people and games live here, and everyone is sent what's on the board. Guests' messages
 * change it only as the rules allow (room.ts). `onChange` hears every change, to keep it over a refresh.
 */
export function useHost(me: Identity, initial: HostState, onChange: (s: HostState) => void) {
  const [state, setState] = useState(initial)
  const [online, setOnline] = useState<boolean | null>(null)
  // The latest, for messages: several can come in before a render.
  const now = useRef(initial)
  const link = useRef<Connection | null>(null)
  const onChangeRef = useRef(onChange)
  useEffect(() => {
    onChangeRef.current = onChange
  })

  const sent = useRef(0)
  const waiting = useRef(0)
  const publish = useCallback(() => {
    if (waiting.current) return
    const go = () => {
      waiting.current = 0
      sent.current = Date.now()
      const s = now.current
      link.current?.send({ t: 'state', people: s.room.people, mover: s.room.mover, view: viewOf(currentGame(s)) })
    }
    const wait = sent.current + PUBLISH_MS - Date.now()
    if (wait <= 0) go()
    else waiting.current = window.setTimeout(go, wait)
  }, [])

  const change = useCallback(
    (edit: (s: HostState) => HostState) => {
      const next = edit(now.current)
      if (next === now.current) return
      now.current = next
      setState(next)
      onChangeRef.current(next)
      publish()
    },
    [publish],
  )
  const changeRoom = useCallback((edit: (r: Room) => Room) => change((s) => ((r) => (r === s.room ? s : { ...s, room: r }))(edit(s.room))), [change])
  const changeGame = useCallback(
    (edit: (g: LessonGame) => LessonGame) =>
      change((s) => {
        const was = currentGame(s)
        const game = edit(was)
        return game === was ? s : { ...s, games: s.games.map((g) => (g === was ? game : g)) }
      }),
    [change],
  )

  useEffect(() => {
    const code = hostOf(now.current.room)
    const away = new Map<string, number>()
    const forget = () => {
      away.forEach((t) => clearTimeout(t))
      away.clear()
    }
    const act = (effect: Effect) => {
      if (!effect) return
      if (effect.t === 'publish') return publish()
      if (effect.t === 'full' || effect.t === 'out') return link.current?.send(effect)
      if (effect.t === 'step') return changeGame((g) => step(g, effect.to))
      // Made for a position that's no longer on the board: they're sent the one that is.
      if (nodeOf(currentGame(now.current)).fen !== effect.on) return publish()
      if (effect.t === 'draw') return changeGame((g) => ({ ...g, shapes: effect.shapes }))
      const before = now.current
      changeGame((g) => play(g, { from: effect.uci.slice(0, 2), to: effect.uci.slice(2, 4), promotion: effect.uci[4] }))
      if (now.current === before) publish()
    }
    const line = connect(code, me, {
      onMessage: (from, message) => {
        const { room, effect } = receive(now.current.room, from, message)
        changeRoom(() => room)
        act(effect)
      },
      onPresent: (ids) => {
        for (const p of now.current.room.people) {
          if (p.id === me.id || ids.has(p.id)) {
            clearTimeout(away.get(p.id))
            away.delete(p.id)
          } else if (!away.has(p.id))
            away.set(
              p.id,
              window.setTimeout(() => {
                away.delete(p.id)
                changeRoom((r) => dropPerson(r, p.id))
              }, AWAY_MS),
            )
        }
      },
      onOnline: (up) => {
        setOnline(up)
        // Cut off, everyone seems to have gone: nobody loses their seat for that.
        if (up) publish()
        else forget()
      },
    })
    link.current = line
    return () => {
      forget()
      clearTimeout(waiting.current)
      waiting.current = 0
      link.current = null
      line.close()
    }
  }, [me, publish, changeRoom, changeGame])

  const actions = useMemo(
    () => ({
      pass: (id: string) => changeRoom((r) => passBoard(r, id)),
      takeBack: () => changeRoom((r) => passBoard(r, hostOf(r))),
      remove: (id: string) => {
        changeRoom((r) => dropPerson(r, id, true))
        link.current?.send({ t: 'out', to: id })
      },
      play: (move: MoveInput) => changeGame((g) => play(g, move)),
      playLine: (ucis: string[]) => changeGame((g) => ucis.reduce<LessonGame>((was, u) => play(was, { from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }), g)),
      select: (id: string) => changeGame((g) => goTo(g, id)),
      step: (to: StepTo) => changeGame((g) => step(g, to)),
      draw: (shapes: Shape[]) => changeGame((g) => (JSON.stringify(g.shapes) === JSON.stringify(shapes) ? g : { ...g, shapes })),
      /** Adds the games that aren't in the list yet: the one on the board stays. */
      add: (games: NewGame[]): AddResult<number> => {
        const { fresh, had } = onlyNew(games, now.current.games)
        if (!fresh.length && had !== null) return { had }
        if (now.current.games.length + fresh.length > GAMES_MAX) return { problem: `A bootcamp can have ${GAMES_MAX} games. Remove some first.` }
        const added = asLesson(fresh, now.current)
        change((s) => ({ ...s, games: [...s.games, ...added] }))
        return { first: added[0].id, added: added.length }
      },
      /** A loaded game, straight onto everyone's board (the one that's in the list already, if it is). */
      load: (game: NewGame): { id: number } | { problem: string } => {
        const { fresh, had } = onlyNew([game], now.current.games)
        if (!fresh.length && had !== null) {
          change((s) => (s.current === had ? s : { ...s, current: had }))
          return { id: had }
        }
        if (now.current.games.length >= GAMES_MAX) return { problem: `A bootcamp can have ${GAMES_MAX} games. Remove some first.` }
        const [added] = asLesson(fresh, now.current)
        change((s) => ({ ...s, games: [...s.games, added], current: added.id }))
        return { id: added.id }
      },
      /** A clean board, straight onto everyone's. */
      newBoard: () =>
        change((s) => {
          if (s.games.length >= GAMES_MAX) return s
          const [game] = asLesson([{ kind: 'Board', tree: createTree() }], s)
          return { ...s, games: [...s.games, game], current: game.id }
        }),
      open: (id: number) => change((s) => (s.current === id || !s.games.some((g) => g.id === id) ? s : { ...s, current: id })),
      rename: (id: number, name: string) => change((s) => ({ ...s, games: s.games.map((g) => (g.id === id ? { ...g, name } : g)) })),
      /** There's always one; removing the one on the board opens its neighbour. */
      removeGame: (id: number) =>
        change((s) => {
          const at = s.games.findIndex((g) => g.id === id)
          if (at < 0 || s.games.length < 2) return s
          const games = s.games.filter((g) => g.id !== id)
          return { ...s, games, current: s.current === id ? games[Math.min(at, games.length - 1)].id : s.current }
        }),
      /** Ends it for everyone. */
      end: () => link.current?.close({ t: 'end' }),
    }),
    [change, changeGame, changeRoom],
  )
  return { state, online, actions }
}
