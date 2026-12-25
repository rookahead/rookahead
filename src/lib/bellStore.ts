// What you've read and cleared in the bell, and the milestones you've been shown, as it's kept on this device and in your account. Each thing has when it was
// last marked, so two devices that marked different things come together with both.

export interface Bell {
  /** When each id was marked (ms): read, or with a minus, unread. Null before the first. */
  marks: Record<string, number> | null
  /** The ids cleared. */
  cleared: string[]
  /** The milestones whose coin you've been shown (coins.ts). */
  told?: string[]
}

/** As many ids as are kept. */
export const KEPT = 300

const strings = (v: unknown) => (Array.isArray(v) ? v.filter((id): id is string => typeof id === 'string') : [])

export function parseBell(raw: unknown): Bell {
  const { marks, cleared, told } = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return {
    marks: marks && typeof marks === 'object' ? Object.fromEntries(Object.entries(marks).filter((m): m is [string, number] => typeof m[1] === 'number')) : null,
    cleared: strings(cleared),
    ...(Array.isArray(told) ? { told: strings(told) } : {}),
  }
}

/** The ids read; null before anything was marked. */
export const readIdsOf = (bell: Bell): string[] | null => bell.marks && Object.keys(bell.marks).filter((id) => bell.marks![id] > 0)

/** Both devices': each id as it was marked last, and everything either cleared or was shown. */
export function mergeBell(a: Bell, b: Bell): Bell {
  const all = { ...a.marks }
  for (const [id, at] of Object.entries(b.marks ?? {})) if (!(id in all) || Math.abs(at) > Math.abs(all[id])) all[id] = at
  const latest = Object.entries(all)
    .sort(([, x], [, y]) => Math.abs(y) - Math.abs(x))
    .slice(0, KEPT)
  return {
    marks: a.marks || b.marks ? Object.fromEntries(latest) : null,
    cleared: [...new Set([...b.cleared, ...a.cleared])].slice(-KEPT),
    ...(a.told || b.told ? { told: [...new Set([...(b.told ?? []), ...(a.told ?? [])])].slice(-KEPT) } : {}),
  }
}
