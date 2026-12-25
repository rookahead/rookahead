// Testing the Android app: how far someone got (TestApp.tsx), kept, as a phone may drop this page while Google's is
// open. Only Google knows who joined, so a step is 'done' when they say so.

export type TestStep = 'opened' | 'done' | null

export interface Testers {
  /** Joining the group, saying yes to testing, then installing from Google Play. */
  steps: [TestStep, TestStep, TestStep]
}

const KEY = 'rookahead.testers'

export function loadTesters(): Testers {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { steps?: unknown[] } | null
    const step = (i: number): TestStep => {
      const s = saved?.steps?.[i]
      return s === 'opened' || s === 'done' ? s : null
    }
    // Kept from when the last two were one step: done meant installed.
    return { steps: [step(0), step(1), saved?.steps?.length === 2 && step(1) === 'done' ? 'done' : step(2)] }
  } catch {
    return { steps: [null, null, null] }
  }
}

export function saveTesters(now: Testers): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(now))
  } catch {
    // Asked again next time; harmless.
  }
}
