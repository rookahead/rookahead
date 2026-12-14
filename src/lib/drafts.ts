import { useSyncExternalStore } from 'react'

/** What you were writing to each friend, kept while the app is open. */
const drafts = new Map<string, string>()
const listeners = new Set<() => void>()

const draftTo = (name: string) => drafts.get(name.toLowerCase()) ?? ''

const subscribe = (f: () => void) => {
  listeners.add(f)
  return () => void listeners.delete(f)
}

export const useDraft = (name: string) => useSyncExternalStore(subscribe, () => draftTo(name))

export function keepDraft(name: string, text: string) {
  drafts.set(name.toLowerCase(), text)
  listeners.forEach((f) => f())
}

/** Something ready to send, unless they were already writing. */
export const suggestDraft = (name: string, text: string) => {
  if (!draftTo(name).trim()) keepDraft(name, text)
}
