import type { MyBadges } from './badges'
import { hasApp } from './banners'
import { onAndroid } from './install'

// "Rookahead is getting an app" (AppNews.tsx): told once on an Android phone, to whoever uses Rookahead there without the app.

export interface Phone {
  android: boolean
  hasApp: boolean
  /** It's been told here before. */
  told: boolean
}

export const isDue = (p: Phone) => p.android && !p.hasApp && !p.told

const KEY = 'rookahead.appnews'
// Told since the page was opened, in case that couldn't be kept.
let told = false

/** For whoever is here now. */
export function appNewsDue(mine: MyBadges | null): boolean {
  try {
    return isDue({ android: onAndroid(), hasApp: hasApp(mine), told: told || localStorage.getItem(KEY) !== null })
  } catch {
    return false
  }
}

export function toldAppNews(): void {
  told = true
  try {
    localStorage.setItem(KEY, 'told')
  } catch {
    // Told again next time; harmless.
  }
}
