// Testing the Android app: how far someone got (TestApp.tsx), kept, as a phone may drop this page while Google's is
// open. Only Google knows who joined, so a step is 'done' when they say so.
import { inApp } from './install'

export type TestStep = 'opened' | 'done' | null

export interface Testers {
  /** Joining the group, then installing from Google Play. */
  steps: [TestStep, TestStep]
  /** The phone's banner was closed. */
  closed: boolean
}

// (index.html reads it too: the banner's place on the loading screen.)
const KEY = 'rookahead.testers'

export function loadTesters(): Testers {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Testers> | null
    const step = (i: number): TestStep => {
      const s = saved?.steps?.[i]
      return s === 'opened' || s === 'done' ? s : null
    }
    return { steps: [step(0), step(1)], closed: saved?.closed === true }
  } catch {
    return { steps: [null, null], closed: false }
  }
}

export function saveTesters(now: Testers): void {
  try {
    // Nothing left to offer once both are done.
    localStorage.setItem(KEY, JSON.stringify({ ...now, closed: now.closed || now.steps.every((s) => s === 'done') }))
  } catch {
    // Asked again next time; harmless.
  }
}

/** An Android phone's browser: where the app could be installed, and isn't what's running. */
export const onAndroid = () => typeof navigator !== 'undefined' && /Android/.test(navigator.userAgent) && !inApp()
