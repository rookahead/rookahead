// Reading what somebody else's browser said: each one what it should be, or undefined.

export const obj = (raw: unknown) => (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
export const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined)
export const number = (v: unknown, min: number, max: number) => (typeof v === 'number' && v >= min && v <= max ? v : undefined)
export const oneOf = <T extends string>(v: unknown, all: readonly T[]) => all.find((x) => x === v)
