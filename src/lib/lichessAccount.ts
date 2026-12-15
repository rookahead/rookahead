import { accountNow, client, deleteAccount, subscribeAccount } from './account'
import { shareLichessName } from './friends'
import { canPlay, disconnectLichess, keepLichess, lichessNow, onLichessLink, onLichessRefused, revokeLichess, type LichessLink } from './lichessAuth'

// Connect Lichess once, for every device you sign in on: the connection is kept on your account, encrypted (schema.sql:
// save_lichess, my_lichess, forget_lichess), and a device that has none takes it from there. One that was connected
// already keeps its own token, as Lichess allows a token one event stream: sharing it, two open devices would take the
// stream from each other. Connections from before this stay on their device until you ask (Settings, Linked accounts).

type Saved = Pick<LichessLink, 'username' | 'token' | 'scopes'>

/**
 * What a device signed in to account `id` does about its connection (`link`), given the account's (`saved`): save its
 * own there, take the account's, follow it with its own token, or let go of one that was disconnected elsewhere.
 */
export function nextStep(link: LichessLink | null, saved: Saved | null, id: string): 'nothing' | 'save' | 'take' | 'follow' | 'drop' {
  if (link?.fresh) return 'save'
  if (!saved) return link?.account ? 'drop' : 'nothing'
  if (!link || (link.account && link.account !== id)) return 'take'
  if (link.username.toLowerCase() !== saved.username.toLowerCase()) return link.account ? 'take' : 'nothing'
  if (canPlay(saved) && !canPlay(link)) return 'take'
  return link.account ? 'nothing' : 'follow'
}

const signedInId = () => (accountNow().status === 'signed-in' ? (accountNow().account?.id ?? null) : null)

/** The account's connection; undefined when it couldn't be asked. */
async function fromAccount(): Promise<Saved | null | undefined> {
  try {
    const { data, error } = await (await client()).rpc('my_lichess')
    if (error) return undefined
    const row = (data as Saved[] | null)?.[0]
    return row ? { username: row.username, token: row.token, scopes: row.scopes } : null
  } catch {
    return undefined
  }
}

async function saveToAccount(link: LichessLink): Promise<boolean> {
  try {
    const { error } = await (await client()).rpc('save_lichess', { token: link.token, username: link.username, scopes: link.scopes })
    return !error
  } catch {
    return false
  }
}

let lastPass = 0

async function pass(): Promise<void> {
  const id = signedInId()
  if (!id) return
  lastPass = Date.now()
  const link = lichessNow()
  const saved = link?.fresh ? null : await fromAccount()
  // Signed out, or connected here, while it was asked.
  if (saved === undefined || signedInId() !== id || lichessNow() !== link) return
  const step = nextStep(link, saved, id)
  if (step === 'save' && (await saveToAccount(link!))) {
    if (lichessNow() === link) keepLichess({ ...own(link!), account: id })
  } else if (step === 'take') keepLichess({ ...saved!, account: id })
  else if (step === 'follow') keepLichess({ ...link!, account: id })
  else if (step === 'drop') {
    keepLichess(null)
    if (link!.account === id) void revokeLichess(link!.token)
  }
}

const own = ({ username, token, scopes }: LichessLink): LichessLink => ({ username, token, scopes })

let passes: Promise<void> = Promise.resolve()
/** One at a time, so a save and a read never cross. */
const settle = () => (passes = passes.then(pass).catch(() => {}))

/** Signed out: the account's connection goes with it, and one made as a guest is this device's alone. */
function asGuest() {
  const link = lichessNow()
  if (link?.account) keepLichess(null)
  else if (link?.fresh) keepLichess(own(link))
}

let following = false
/** Keeps this device's Lichess connection and the account's together, from when the app opens. */
export function followLichessAccount(): void {
  if (following) return
  following = true
  let was = ''
  const look = () => {
    const { status, account } = accountNow()
    const now = status === 'signed-in' ? (account?.id ?? '') : status
    if (now === was) return
    was = now
    if (status === 'guest') asGuest()
    else if (status === 'signed-in') void settle()
  }
  subscribeAccount(look)
  look()
  onLichessLink((link) => {
    if (!link?.fresh) return
    if (accountNow().status === 'guest') asGuest()
    else void settle()
  })
  // Lichess turned it down. Connected again on another device since: the account has the new one. If not, it's over there too.
  onLichessRefused((link) => {
    passes = passes
      .then(async () => {
        const id = signedInId()
        const saved = id ? await fromAccount() : null
        if (!id || !saved || signedInId() !== id || lichessNow()) return
        if (saved.token !== link.token) keepLichess({ ...saved, account: id })
        else await (await client()).rpc('forget_lichess', { only_token: link.token })
      })
      .catch(() => {})
  })
  // Back here after connecting on another device.
  document.addEventListener('visibilitychange', () => {
    const link = lichessNow()
    if (document.visibilityState === 'visible' && (!link || link.fresh) && Date.now() - lastPass > 5000) void settle()
  })
}

/** Keeps a connection made before on the account too, as you asked. False when that didn't work. */
export async function shareWithDevices(): Promise<boolean> {
  const link = lichessNow()
  if (!link) return false
  keepLichess({ ...link, fresh: true })
  await settle()
  const now = lichessNow()
  if (now?.fresh) keepLichess(own(now))
  return Boolean(lichessNow()?.account)
}

/** Disconnects: on every device when it's the account's. Returns an error message, or null. */
export async function disconnectEverywhere(): Promise<string | null> {
  const link = lichessNow()
  let saved: Saved | null | undefined = null
  if (signedInId() && (link?.account || link?.fresh)) {
    const failed = 'Couldn’t disconnect. Try again in a moment.'
    saved = await fromAccount()
    if (saved === undefined) return failed
    try {
      const { error } = await (await client()).rpc('forget_lichess')
      if (error) return failed
    } catch {
      return failed
    }
  }
  await Promise.all([disconnectLichess(), shareLichessName(null), saved && saved.token !== link?.token && revokeLichess(saved.token)])
  return null
}

/** Deletes the account, and has Lichess cancel the connection that was kept on it. */
export async function deleteWithLichess(): Promise<string | null> {
  const link = lichessNow()
  const saved = await fromAccount()
  const err = await deleteAccount()
  if (err) return err
  const tokens = new Set([saved?.token, link?.account && link.token])
  for (const token of tokens) if (token) void revokeLichess(token)
  return null
}
