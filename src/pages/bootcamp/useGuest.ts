import { useCallback, useEffect, useRef, useState } from 'react'
import { connect, type Connection } from '../../lib/bootcamp/connection'
import { HOST_WAIT_MS, readState, type Ask, type RoomState } from '../../lib/bootcamp/room'
import type { Identity } from '../../lib/bootcamp/sealed'

/** joining; in it; or why not: it's full, you were removed, it has ended, or its host isn't there. */
export type GuestPhase = 'joining' | 'in' | 'full' | 'out' | 'ended' | 'nobody'

/** Asked again this often until the host answers. */
const ASK_MS = 2500
/** With no answer for this long, its host isn't there. */
const NOBODY_MS = 12_000
/** The host is gone only after this long: who's connected comes and goes for a moment as you connect. */
const BLIP_MS = 3000

/** In someone's bootcamp: what its host sends, and how to ask for things. Only messages signed by the host count. */
export function useGuest(code: string, me: Identity, name: string) {
  const [phase, setPhase] = useState<GuestPhase>('joining')
  const [room, setRoom] = useState<RoomState | null>(null)
  const [online, setOnline] = useState<boolean | null>(null)
  /** When the host lost their connection; they have HOST_WAIT_MS to come back. */
  const [lostAt, setLostAt] = useState<number | null>(null)
  const link = useRef<Connection | null>(null)

  useEffect(() => {
    let at: GuestPhase = 'joining'
    let asking = 0
    let nobody = 0
    let blip = 0
    let ending = 0
    /** When the host went, kept through drops of our own: those don't start their wait again. */
    let since = 0
    const go = (p: GuestPhase) => {
      at = p
      setPhase(p)
      if (p === 'joining' || p === 'in') return
      stop()
      line.close()
    }
    const stop = () => {
      clearInterval(asking)
      for (const t of [nobody, blip, ending]) clearTimeout(t)
      asking = nobody = blip = ending = 0
    }
    const ask = () => line.send({ t: 'join', name } satisfies Ask)
    const join = () => {
      clearInterval(asking)
      ask()
      asking = window.setInterval(ask, ASK_MS)
      if (at === 'joining' && !nobody) nobody = window.setTimeout(() => go('nobody'), NOBODY_MS)
    }
    const stopWaiting = () => {
      clearTimeout(blip)
      clearTimeout(ending)
      blip = ending = 0
      setLostAt(null)
    }
    const hostBack = () => {
      since = 0
      stopWaiting()
    }
    const line = connect(code, me, {
      onMessage: (from, message) => {
        if (from !== code || (at !== 'joining' && at !== 'in')) return
        const m = message as { t?: unknown; to?: unknown } | null
        if (m?.t === 'end') return go('ended')
        if (m?.t === 'full' && m.to === me.id) return go('full')
        if (m?.t === 'out' && m.to === me.id) return go('out')
        const state = readState(message)
        if (!state) return
        hostBack()
        if (state.people.some((p) => p.id === me.id)) {
          clearInterval(asking)
          clearTimeout(nobody)
          asking = nobody = 0
          setRoom(state)
          go('in')
        } else if (at === 'in' && !asking) join() // Away long enough to lose the seat: ask for another.
      },
      onPresent: (ids) => {
        if (at !== 'in') return
        if (ids.has(code)) {
          // Back from a drop: whatever changed meanwhile comes with the answer.
          if (since) join()
          hostBack()
        } else if (!blip && !ending)
          blip = window.setTimeout(() => {
            blip = 0
            since ||= Date.now()
            setLostAt(since)
            ending = window.setTimeout(() => go('ended'), since + HOST_WAIT_MS - Date.now())
          }, BLIP_MS)
      },
      onOnline: (up) => {
        setOnline(up)
        if (up) join()
        else {
          // It's our own connection: that says nothing about the host's.
          clearInterval(asking)
          asking = 0
          stopWaiting()
        }
      },
    })
    link.current = line
    return () => {
      stop()
      link.current = null
      // Gone from the page: the seat is kept for a moment, in case it's a refresh. `leave` gives it up at once.
      line.close()
    }
  }, [code, me, name])

  const send = useCallback((message: Ask) => link.current?.send(message), [])
  const leave = useCallback(() => link.current?.close({ t: 'leave' } satisfies Ask), [])
  return { phase, room, online, lostAt, send, leave }
}
