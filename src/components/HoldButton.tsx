import { useEffect, useRef, type ButtonHTMLAttributes, type MouseEvent, type PointerEvent } from 'react'

/** A press steps at once; held this long, it starts stepping again, every FIRST ms at first, speeding up to every FASTEST. */
const WAIT = 350
const FIRST = 120
const FASTEST = 70

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> & { onStep: () => void }

/**
 * A ‹ or › move button: it steps as it is pressed; held down, it keeps stepping through the moves, faster and
 * faster, until it is let go or there is nothing left to step to.
 */
export function HoldButton({ onStep, disabled, onPointerDown, ...rest }: Props) {
  const step = useRef(onStep)
  step.current = onStep
  const off = useRef(disabled)
  off.current = disabled
  const timer = useRef<number | undefined>(undefined)
  const gap = useRef(FIRST)

  const stop = () => {
    window.clearTimeout(timer.current)
    timer.current = undefined
  }
  useEffect(() => stop, [])
  useEffect(() => {
    if (disabled) stop()
  }, [disabled])

  const end = () => stop()
  const tick = () => {
    if (off.current) return stop()
    step.current()
    timer.current = window.setTimeout(tick, gap.current)
    gap.current = Math.max(FASTEST, gap.current * 0.85)
  }
  const down = (e: PointerEvent<HTMLButtonElement>) => {
    onPointerDown?.(e)
    if (e.button !== 0) return
    stop()
    if (off.current) return
    step.current()
    gap.current = FIRST
    timer.current = window.setTimeout(tick, WAIT)
    window.addEventListener('pointerup', end, { once: true })
    window.addEventListener('pointercancel', end, { once: true })
  }
  // A press has stepped already. Only a click from the keyboard (detail 0) steps here: on a phone the click
  // after a tap can come late, so a timed guard let it step a second time.
  const click = (e: MouseEvent<HTMLButtonElement>) => {
    if (e.detail === 0) step.current()
  }
  return (
    <button
      {...rest}
      disabled={disabled}
      onPointerDown={down}
      onClick={click}
      onContextMenu={(e) => e.preventDefault()}
      data-hold=""
    />
  )
}
