// The ways in to the year's rewind (/2026): Home's banner and the front page's button, until the middle of January.
// (index.html reads both of these too, for their place on the loading screen.)
const KEY = 'rookahead.year'
const UNTIL = new Date(2027, 0, 16)

export const yearSeason = (now = Date.now()): boolean => now < UNTIL.getTime()

/** Home's card shows: in season, and not closed. */
export function yearCardOn(now = Date.now()): boolean {
  try {
    return yearSeason(now) && localStorage.getItem(KEY) !== 'closed'
  } catch {
    return yearSeason(now)
  }
}

export function closeYearCard(): void {
  try {
    localStorage.setItem(KEY, 'closed')
  } catch {
    // Back next time; harmless.
  }
}
