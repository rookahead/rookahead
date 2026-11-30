import type { CSSProperties } from 'react'

interface Props {
  label: string
  /** Each step's name, in order. */
  steps: string[]
  value: number
  onPick: (value: number) => void
}

/**
 * A slider in steps, a dot at each. The handle only ever rests on a dot: dragged, clicked or moved with the keyboard, it
 * glides from one to another. A native range input lies over the drawing, unseen, and does all the picking.
 */
export function StepSlider({ label, steps, value, onPick }: Props) {
  const last = steps.length - 1
  const at = (i: number) => ({ '--part': i / last }) as CSSProperties
  return (
    <div className="step-slider" style={at(value)}>
      <span className="step-slider-track" aria-hidden>
        <span className="step-slider-fill" />
      </span>
      {steps.map((step, i) => (
        <i key={step} className={`step-slider-dot ${i < value ? 'on' : ''}`} style={at(i)} aria-hidden />
      ))}
      <input type="range" min={0} max={last} step={1} value={value} aria-label={label} aria-valuetext={steps[value]} onChange={(e) => onPick(Number(e.target.value))} />
      <span className="step-slider-handle" aria-hidden />
    </div>
  )
}
