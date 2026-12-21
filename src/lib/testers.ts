// Testing the Android app: how far someone got (TestApp.tsx), kept, as a phone may drop this page while Google's is
// open. Only Google knows who joined, so a step is 'done' when they say so.

export type TestStep = 'opened' | 'done' | null

export interface Testers {
  /** Joining the group, then installing from Google Play. */
  steps: [TestStep, TestStep]
}

const KEY = 'rookahead.testers'

export function loadTesters(): Testers {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Testers> | null
    const step = (i: number): TestStep => {
      const s = saved?.steps?.[i]
      return s === 'opened' || s === 'done' ? s : null
    }
    return { steps: [step(0), step(1)] }
  } catch {
    return { steps: [null, null] }
  }
}

export function saveTesters(now: Testers): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(now))
  } catch {
    // Asked again next time; harmless.
  }
}
