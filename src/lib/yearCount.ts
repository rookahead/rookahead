// How the year's rewind does, as four totals a day: seen, watched to the end, shared, saved. Only the word is sent,
// signed in or not: never the username, the numbers on the cards, or anything to tell one person from another
// (supabase/schema.sql, count_rewind).
export type YearMoment = 'started' | 'finished' | 'shared' | 'saved'

const URL_BASE: string | undefined = import.meta.env.VITE_SUPABASE_URL
const KEY: string | undefined = import.meta.env.VITE_SUPABASE_KEY

/** Counts each moment once for one story. On rookahead.com only, so trying it out elsewhere isn't counted. */
export function yearCounter(): (what: YearMoment) => void {
  const told = new Set<YearMoment>()
  return (what) => {
    if (told.has(what)) return
    told.add(what)
    if (!URL_BASE || !KEY || location.hostname !== 'rookahead.com') return
    // Still sent if the page is closed right after; one that fails isn't counted, which is fine.
    void fetch(`${URL_BASE}/rest/v1/rpc/count_rewind`, {
      method: 'POST',
      headers: { apikey: KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ what }),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      keepalive: true,
    }).catch(() => {})
  }
}
