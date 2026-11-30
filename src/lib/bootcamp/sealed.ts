// Bootcamp has no accounts, and anyone with the link can send to its channel. So everyone has a key pair of their
// own and signs what they send. A person's id comes from their public key, and a bootcamp's code is its host's id:
// with the link you know which key is the host's, and nobody else can pass for the host, or for another guest.

export interface Identity {
  id: string
  /** The raw public key, base64. */
  publicKey: string
  keys: CryptoKeyPair
}

/** A message as it's sent: the sender's key, the words, and their signature. */
export interface Sealed {
  k: string
  b: string
  s: string
}

const CURVE = { name: 'ECDSA', namedCurve: 'P-256' } as const
const SIGN = { name: 'ECDSA', hash: 'SHA-256' } as const
const ALPHABET = 'abcdefghijklmnopqrstuvwxyz234567'
/** 80 bits of the key's hash. */
const ID_LENGTH = 16
/** Longer than anything we send: not worth checking. */
const MAX_BODY = 60_000

const toBase64 = (bytes: ArrayBuffer) => btoa(Array.from(new Uint8Array(bytes), (b) => String.fromCharCode(b)).join(''))
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0))

/** A public key's id. */
export async function idOf(publicKey: string): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', fromBase64(publicKey)))
  let id = ''
  let bits = 0
  let held = 0
  for (const byte of hash) {
    held = (held << 8) | byte
    bits += 8
    while (bits >= 5 && id.length < ID_LENGTH) {
      id += ALPHABET[(held >> (bits - 5)) & 31]
      bits -= 5
    }
    held &= (1 << bits) - 1
  }
  return id
}

async function identityFrom(keys: CryptoKeyPair): Promise<Identity> {
  const publicKey = toBase64(await crypto.subtle.exportKey('raw', keys.publicKey))
  return { id: await idOf(publicKey), publicKey, keys }
}

export const createIdentity = async (): Promise<Identity> => identityFrom(await crypto.subtle.generateKey(CURVE, true, ['sign', 'verify']))

/** To keep over a refresh, in this tab only (sessionStorage). */
export const saveIdentity = async (me: Identity) => ({ private: await crypto.subtle.exportKey('jwk', me.keys.privateKey), public: await crypto.subtle.exportKey('jwk', me.keys.publicKey) })

export async function loadIdentity(saved: unknown): Promise<Identity | null> {
  try {
    const { private: priv, public: pub } = saved as { private: JsonWebKey; public: JsonWebKey }
    return await identityFrom({
      privateKey: await crypto.subtle.importKey('jwk', priv, CURVE, true, ['sign']),
      publicKey: await crypto.subtle.importKey('jwk', pub, CURVE, true, ['verify']),
    })
  } catch {
    return null
  }
}

// Each message is numbered after the one before, over a refresh too: it starts from the clock.
let last = 0
const nextNumber = () => (last = Math.max(last + 1, Date.now()))

/** Signs `message` for this room. Its number is taken now, so messages keep the order they were made in. */
export async function seal(me: Identity, room: string, message: unknown): Promise<Sealed> {
  const b = JSON.stringify({ room, n: nextNumber(), message })
  return { k: me.publicKey, b, s: toBase64(await crypto.subtle.sign(SIGN, me.keys.privateKey, new TextEncoder().encode(b))) }
}

/**
 * Reads what comes in for a room, one at a time and in order: who sent it and the message. Null if it isn't signed
 * by its sender, is for another room, or is an old one sent again.
 */
export function newReader(room: string) {
  const seen = new Map<string, number>()
  const known = new Map<string, { id: string; key: CryptoKey }>()
  let queue: Promise<unknown> = Promise.resolve()

  const open = async (raw: unknown): Promise<{ from: string; message: unknown } | null> => {
    try {
      const { k, b, s } = raw as Sealed
      if (typeof k !== 'string' || typeof b !== 'string' || typeof s !== 'string' || k.length > 120 || s.length > 120 || b.length > MAX_BODY) return null
      let sender = known.get(k)
      if (!sender) sender = { id: await idOf(k), key: await crypto.subtle.importKey('raw', fromBase64(k), CURVE, false, ['verify']) }
      if (!(await crypto.subtle.verify(SIGN, sender.key, fromBase64(s), new TextEncoder().encode(b)))) return null
      const body = JSON.parse(b) as { room?: unknown; n?: unknown; message?: unknown }
      if (body.room !== room || typeof body.n !== 'number' || body.n <= (seen.get(sender.id) ?? 0)) return null
      // Remembered only once it's really theirs; a flood of made-up keys can't grow these for ever.
      if (known.size > 200) known.clear()
      known.set(k, sender)
      seen.set(sender.id, body.n)
      return { from: sender.id, message: body.message }
    } catch {
      return null
    }
  }
  return (raw: unknown) => {
    const result = queue.then(() => open(raw))
    queue = result
    return result
  }
}
