import type { CSSProperties } from 'react'

interface Props<T extends string> {
  label: string
  value: T
  options: [T, string][]
  onChange: (value: T) => void
  /** Shorter, as wide as its words. */
  small?: boolean
}

/** A few choices in one outlined pill; the filled one slides across to the choice made. */
export function PillTabs<T extends string>({ label, value, options, onChange, small = false }: Props<T>) {
  const at = options.findIndex(([v]) => v === value)
  return (
    <div className={`pill-tabs ${small ? 'small' : ''}`} role="radiogroup" aria-label={label} style={{ '--count': options.length, '--at': at } as CSSProperties}>
      {at >= 0 && <span className="pill-tabs-on" aria-hidden />}
      {options.map(([v, text]) => (
        <button key={v} type="button" role="radio" aria-checked={v === value} onClick={() => v !== value && onChange(v)}>
          {text}
        </button>
      ))}
    </div>
  )
}
