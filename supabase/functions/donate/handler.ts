// Donations by UPI and card, through Razorpay (the donate page's checkout: scripts/donate-pay.js).
//   POST /donate/start    { rupees }  a new donation: its key, and the order to pay
//   POST /donate/check    { key }     whether it's paid, asked of Razorpay itself
//   POST /donate/webhook              Razorpay telling us, for whoever closed the page
// Nothing the page says is taken as a payment: a donation is paid only when Razorpay has captured its order's amount.
// With a test key (rzp_test_…) every donation is marked as a test: no badge, no message, no receipt number.

export type Env = (name: string) => string | undefined

interface Donation {
  key: string
  order_id: string | null
  paise: number
  test: boolean
  paid: boolean
}
interface Payment {
  id: string
  status: string
  amount: number
  currency: string
  method?: string
}

const SITE = /^https:\/\/(www\.)?rookahead\.com$/
const OURS = /^(https:\/\/(www\.)?rookahead\.com|https:\/\/([a-z0-9-]+\.)?rookahead\.pages\.dev|http:\/\/localhost:\d+)$/
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
export const LEAST = 10
export const MOST = 50000

const named = (json: string | undefined): string | undefined => {
  try {
    return (JSON.parse(json ?? '') as Record<string, string>).default
  } catch {
    return undefined
  }
}

export async function handle(req: Request, env: Env, get: typeof fetch = fetch): Promise<Response> {
  const origin = req.headers.get('origin') ?? ''
  const cors: Record<string, string> = OURS.test(origin)
    ? { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'authorization, apikey, content-type', 'access-control-allow-methods': 'POST', vary: 'origin' }
    : {}
  const say = (status: number, body: unknown) => Response.json(body, { status, headers: cors })
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  if (req.method !== 'POST') return say(405, { error: 'method' })

  const id = env('RAZORPAY_KEY_ID')
  const secret = env('RAZORPAY_KEY_SECRET')
  const base = env('SUPABASE_URL')
  const admin = named(env('SUPABASE_SECRET_KEYS')) ?? env('SUPABASE_SERVICE_ROLE_KEY')
  const open = named(env('SUPABASE_PUBLISHABLE_KEYS')) ?? env('SUPABASE_ANON_KEY')
  if (!id || !secret || !base || !admin || !open) return say(503, { error: 'closed' })
  const test = !id.startsWith('rzp_live_')

  /** One of the database's own functions (supabase/schema.sql), which only this may call. */
  const db = async <T>(name: string, args: Record<string, unknown>): Promise<T> => {
    const headers: Record<string, string> = { apikey: admin, 'content-type': 'application/json' }
    // The old kind of key is a token, and is sent as one.
    if (admin.startsWith('eyJ')) headers.authorization = `Bearer ${admin}`
    const r = await get(`${base}/rest/v1/rpc/${name}`, { method: 'POST', headers, body: JSON.stringify(args) })
    if (!r.ok) throw new Error(`${name}: ${r.status}`)
    const text = await r.text()
    return (text ? JSON.parse(text) : null) as T
  }
  const razorpay = (path: string, body?: unknown) =>
    get(`https://api.razorpay.com/v1/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { authorization: `Basic ${btoa(`${id}:${secret}`)}`, 'content-type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}),
    })

  /** Whether Razorpay has the money for this one; if it does, it's written down (once, however often it's asked). */
  const settle = async (d: Donation): Promise<boolean> => {
    if (d.paid) return true
    if (!d.order_id || d.test !== test) return false
    const r = await razorpay(`orders/${d.order_id}/payments`)
    if (!r.ok) throw new Error(`payments: ${r.status}`)
    const right = ((await r.json()) as { items: Payment[] }).items.filter((p) => p.amount === d.paise && p.currency === 'INR')
    let paid = right.find((p) => p.status === 'captured')
    const held = right.find((p) => p.status === 'authorized')
    if (!paid && held) {
      const c = await razorpay(`payments/${held.id}/capture`, { amount: held.amount, currency: 'INR' })
      // Refused when it was captured in the meantime: the next ask finds it so.
      if (c.ok) paid = (await c.json()) as Payment
    }
    if (paid?.status !== 'captured') return false
    return db<boolean>('donation_paid', { oid: d.order_id, pid: paid.id, how: paid.method ?? null, got: paid.amount })
  }

  try {
    const what = new URL(req.url).pathname.split('/').pop()
    const raw = await req.text()
    if (raw.length > 100_000) return say(413, { error: 'size' })

    if (what === 'webhook') {
      const key = env('RAZORPAY_WEBHOOK_SECRET')
      if (!key) return say(503, { error: 'closed' })
      if (!(await signed(raw, req.headers.get('x-razorpay-signature') ?? '', key))) return say(401, { error: 'signature' })
      const order = (JSON.parse(raw) as { payload?: { payment?: { entity?: { order_id?: string } } } }).payload?.payment?.entity?.order_id
      const d = order ? await db<Donation | null>('donation_find', { oid: order }) : null
      // Not one of ours: nothing to do, and no use in sending it again.
      return say(200, { paid: d ? await settle(d) : false })
    }

    if (!OURS.test(origin)) return say(403, { error: 'origin' })
    let body: { rupees?: unknown; key?: unknown }
    try {
      body = (JSON.parse(raw) ?? {}) as typeof body
    } catch {
      return say(400, { error: 'body' })
    }

    if (what === 'check') {
      if (typeof body.key !== 'string' || !UUID.test(body.key)) return say(400, { error: 'key' })
      const d = await db<Donation | null>('donation_find', { k: body.key })
      return d ? say(200, { paid: await settle(d) }) : say(404, { error: 'key' })
    }

    if (what === 'start') {
      // The live site never takes a test payment.
      if (test && SITE.test(origin)) return say(503, { error: 'closed' })
      const { rupees } = body
      if (typeof rupees !== 'number' || !Number.isInteger(rupees) || rupees < LEAST || rupees > MOST) return say(400, { error: 'amount' })
      let who: string | null = null
      const token = /^Bearer (.+)$/.exec(req.headers.get('authorization') ?? '')?.[1]
      if (token && token !== open) {
        const u = await get(`${base}/auth/v1/user`, { headers: { apikey: open, authorization: `Bearer ${token}` } })
        // Better to ask again than to take it as a guest's, without their badge.
        if (!u.ok) return say(401, { error: 'login' })
        who = ((await u.json()) as { id: string }).id
      }
      const paise = rupees * 100
      const key = await db<string | null>('donation_new', { who, paise, test })
      if (!key) return say(429, { error: 'busy' })
      const r = await razorpay('orders', { amount: paise, currency: 'INR', receipt: key })
      if (!r.ok) {
        console.error('order', r.status, (await r.text()).slice(0, 300))
        return say(502, { error: 'razorpay' })
      }
      const order = ((await r.json()) as { id: string }).id
      await db('donation_order', { k: key, oid: order })
      return say(200, { key, order, paise, id, test })
    }
    return say(404, { error: 'path' })
  } catch (e) {
    console.error(e instanceof Error ? e.message : 'failed')
    return say(500, { error: 'failed' })
  }
}

/** Whether Razorpay signed this body with the webhook's secret. */
async function signed(body: string, signature: string, secret: string): Promise<boolean> {
  if (!/^[0-9a-f]{64}$/.test(signature)) return false
  const text = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', text.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify'])
  const bytes = Uint8Array.from(signature.match(/../g)!, (h) => parseInt(h, 16))
  return crypto.subtle.verify('HMAC', key, bytes, text.encode(body))
}
