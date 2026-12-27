import { accountNow } from './account'
import type { MyBadges } from './badges'
import { canClaim } from './badges'
import { inApp, onAndroid, onIphone } from './install'
import { APP_IN_TESTING } from './links'
import { loadTesters } from './testers'
import { logUse } from './usage'
import { closeYearCard, yearCardOn } from './yearCard'

// Home's banners, one place for all of them (HomeBanners.tsx): who sees which, in what order, and which were closed.

export type BannerKind = 'app' | 'founder' | 'year'

export interface Reader {
  device: 'android' | 'iphone' | 'computer'
  /** They have the app, or are in it. */
  hasApp: boolean
  /** The founder badge is theirs to claim, and its ten isn't resting. */
  founder: boolean
  /** The year's rewind is on, and not closed. */
  year: boolean
  appClosed: boolean
  founderClosed: boolean
}

/** What they see, the most useful first: on an Android phone the app comes before everything, on a computer after it. */
export function pickBanners(r: Reader): BannerKind[] {
  const app = !r.hasApp && !r.appClosed && r.device !== 'iphone'
  const list: (BannerKind | false)[] = [
    app && r.device === 'android' && 'app',
    r.founder && !r.founderClosed && 'founder',
    r.year && 'year',
    app && r.device === 'computer' && 'app',
  ]
  return list.filter((k): k is BannerKind => k !== false)
}

/** The number the next to claim gets. */
export const nextFounder = (m: MyBadges | null) => (m ? 101 - m.left : 1)
/** Founder numbers go out by tens (#6 to #15, #16 to #25…, schema.sql, founder_resting): closing the banner closes it for this ten. */
export const founderTen = (no: number) => Math.floor((no + 4) / 10)

interface Kept {
  appClosed: boolean
  /** The ten it was closed in. */
  founderClosed: number | null
  /** The last day each was noted as seen. */
  seen: Partial<Record<BannerKind, string>>
  /** Home had a banner last time (index.html keeps its place on the loading screen). */
  place: boolean | null
}

const KEY = 'rookahead.banners'

export function loadBanners(): Kept {
  try {
    const k = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Kept> | null
    return {
      appClosed: k?.appClosed === true,
      founderClosed: typeof k?.founderClosed === 'number' ? k.founderClosed : null,
      seen: k?.seen && typeof k.seen === 'object' ? k.seen : {},
      place: typeof k?.place === 'boolean' ? k.place : null,
    }
  } catch {
    return { appClosed: false, founderClosed: null, seen: {}, place: null }
  }
}

function save(change: Partial<Kept>): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...loadBanners(), ...change }))
  } catch {
    // Back next time; harmless.
  }
}

/** They have the app, are in it, or there's nothing to try any more. */
export function hasApp(mine: MyBadges | null): boolean {
  const tester = mine?.tester?.day != null || Boolean(mine?.badges.some((b) => b.kind === 'tester'))
  return !APP_IN_TESTING || inApp() || tester || loadTesters().steps[2] === 'done'
}

/** The banners for whoever is here now. */
export function bannersNow(mine: MyBadges | null): BannerKind[] {
  const kept = loadBanners()
  return pickBanners({
    device: onAndroid() ? 'android' : onIphone() ? 'iphone' : 'computer',
    hasApp: hasApp(mine),
    founder: canClaim(mine) && !mine!.resting,
    year: yearCardOn(),
    appClosed: kept.appClosed,
    founderClosed: kept.founderClosed === founderTen(nextFounder(mine)),
  })
}

export const keepPlace = (place: boolean) => {
  if (loadBanners().place !== place) save({ place })
}

export function closeBanner(kind: BannerKind, mine: MyBadges | null): void {
  if (kind === 'year') closeYearCard()
  else save(kind === 'app' ? { appClosed: true } : { founderClosed: founderTen(nextFounder(mine)) })
  logUse('help', `shut-${kind}`)
}

/** It's on the screen: noted once a day. */
export function bannerSeen(kind: BannerKind): void {
  const today = new Date().toISOString().slice(0, 10)
  const { seen } = loadBanners()
  if (accountNow().status === 'guest' || seen[kind] === today) return
  save({ seen: { ...seen, [kind]: today } })
  logUse('help', `saw-${kind}`)
}
