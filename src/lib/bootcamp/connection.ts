import type { RealtimeChannel } from '@supabase/supabase-js'
import { client } from '../account'
import { newReader, seal, type Identity } from './sealed'

// A bootcamp's line to everyone in it: a Supabase Realtime channel named after its code. Nothing is stored. What
// matters is signed (sealed.ts); who's connected (presence) is only used to notice people leaving.

export interface Handlers {
  onMessage: (from: string, message: unknown) => void
  /** The ids connected now. */
  onPresent: (ids: ReadonlySet<string>) => void
  /** Connected (again), or cut off. */
  onOnline: (online: boolean) => void
}

export interface Connection {
  send: (message: unknown) => void
  /** `last`: said on the way out. */
  close: (last?: unknown) => void
}

// Supabase hands back the same channel for the same name until it's removed: a new line waits for old ones to go.
let closing: Promise<unknown> = Promise.resolve()

/** After the channel is closed on us, how long before it's opened again. */
const REOPEN_MS = 2000

export function connect(code: string, me: Identity, handlers: Handlers): Connection {
  const read = newReader(code)
  let channel: RealtimeChannel | null = null
  let online = false
  let closed = false
  let retry = 0
  let sending: Promise<unknown> = Promise.resolve()

  const setOnline = (now: boolean) => {
    if (closed || now === online) return
    online = now
    handlers.onOnline(now)
  }

  const open = async () => {
    const c = await client()
    await closing
    if (closed) return
    const ch = c.channel(`bootcamp:${code}`, { config: { broadcast: { self: false }, presence: { key: me.id } } })
    channel = ch
    const lost = () => {
      if (closed || channel !== ch) return
      setOnline(false)
    }
    ch.on('broadcast', { event: 'm' }, ({ payload }) => {
      void read(payload).then((got) => got && !closed && handlers.onMessage(got.from, got.message))
    })
    ch.on('presence', { event: 'sync' }, () => !closed && channel === ch && handlers.onPresent(new Set(Object.keys(ch.presenceState()))))
    ch.subscribe((status) => {
      if (closed || channel !== ch) return
      if (status === 'SUBSCRIBED') {
        void ch.track({})
        // Joined again by itself after a drop counts too: whatever was said meanwhile was missed.
        online = false
        setOnline(true)
      } else {
        lost()
        // The others are tried again by the client itself.
        if (status === 'CLOSED') {
          clearTimeout(retry)
          retry = window.setTimeout(() => {
            closing = closing.then(() => c.removeChannel(ch)).catch(() => {})
            start()
          }, REOPEN_MS)
        }
      }
    })
  }
  const start = () =>
    void open().catch(() => {
      if (!closed) retry = window.setTimeout(start, REOPEN_MS)
    })
  start()

  // Signed and sent one after another, so they arrive in order. Cut off, they're dropped: coming back online, the
  // host sends the whole room again and a guest asks for it.
  const send = (message: unknown) => {
    sending = sending
      .then(async () => {
        const ch = channel
        if (!ch || !online) return
        const payload = await seal(me, code, message)
        if (channel === ch && online) await ch.send({ type: 'broadcast', event: 'm', payload })
      })
      .catch(() => {})
  }

  return {
    send,
    close: (last) => {
      if (closed) return
      if (last !== undefined) send(last)
      closed = true
      clearTimeout(retry)
      const ch = channel
      const goodbye = sending.then(async () => {
        // A moment for the last words to go.
        await new Promise((r) => setTimeout(r, last === undefined ? 0 : 250))
        if (ch) await (await client()).removeChannel(ch)
      })
      closing = Promise.all([closing, goodbye]).catch(() => {})
    },
  }
}
