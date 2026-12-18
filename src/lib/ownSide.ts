import type { Color } from './evaluation'
import type { PgnHeaders } from './tree'

const TAG = { white: 'White', black: 'Black' } as const

/** The side you played, or null. `logins` are your names on other sites. */
export function ownSide(headers: PgnHeaders, logins: string[], theirs = false): Color | null {
  const name = (c: Color) => headers[TAG[c]]?.trim() ?? ''
  const sides = ['white', 'black'] as const
  // Games played or added here call you "You"; in one from a link (`theirs`), that's whoever shared it.
  const you = theirs ? undefined : sides.find((c) => name(c) === 'You')
  const mine = logins.map((l) => l.trim().toLowerCase()).filter(Boolean)
  return you ?? sides.find((c) => mine.includes(name(c).toLowerCase())) ?? null
}

/** The headers with your username in place of "You". */
export const withUsername = (headers: PgnHeaders, own: Color | null, username: string | null): PgnHeaders =>
  own && username && headers[TAG[own]] === 'You' ? { ...headers, [TAG[own]]: username } : headers
