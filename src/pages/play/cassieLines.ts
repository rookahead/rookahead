import { useEffect, useRef, useState } from 'react'
import type { ClockSetting } from '../../lib/clock'

// What Cassie says on her setup: a line for each level, in her own voice as she grows up, and a word when you pick a
// colour or a time. Tapping her has her say something else.

export const LEVEL_LINES: [string, string][] = [
  ['Hi! I just learned how the pieces move.', 'Is the horse the one that jumps?'],
  ['I know all the rules now. Mostly.', 'I get a little better every game!'],
  ['Leave a piece hanging and I’ll take it.', 'I’m starting to see some tricks.'],
  ['I can spot a fork now. Watch your pieces.', 'I’ve been practising my tactics.'],
  ['I know my openings. Do you?', 'Careful: I punish loose pieces now.'],
  ['I see a few moves ahead now.', 'Let’s have a real fight.'],
  ['I hardly ever slip now. Bring your best.', 'You’ll have to earn every point.'],
  ['This is me at my strongest. Good luck.', 'Very few people beat me. Will you?'],
]

const SIDE_LINES = {
  white: 'You go first. Show me your opening.',
  black: 'I’ll move first, then.',
  random: 'We’ll toss a coin for colours.',
} as const

function timeLine(clock: ClockSetting): string {
  if (clock === 'none') return 'No clock. Take all the time you need.'
  const minutes = Number(clock.split('+')[0]) / 60
  if (minutes < 3) return 'Bullet? I hope your hand is quick!'
  if (minutes < 10) return 'Blitz! Let’s keep it snappy.'
  if (minutes < 30) return 'Rapid: time to think, but not forever.'
  return 'A long game. I like those.'
}

interface Setup {
  level: number
  color: keyof typeof SIDE_LINES
  clock: ClockSetting
}

/** Her line for the setup as it stands, what to show while she's pleased, and a tap's next line. */
export function useCassieLine(setup: Setup) {
  const [said, setSaid] = useState({ text: LEVEL_LINES[setup.level - 1][0], n: 0 })
  const [pleased, setPleased] = useState(0)
  const was = useRef(setup)
  useEffect(() => {
    const before = was.current
    was.current = setup
    if (before.level !== setup.level) setSaid({ text: LEVEL_LINES[setup.level - 1][0], n: 0 })
    else if (before.color !== setup.color) setSaid({ text: SIDE_LINES[setup.color], n: 0 })
    else if (before.clock !== setup.clock) setSaid({ text: timeLine(setup.clock), n: 0 })
  }, [setup])
  // A happy face for a moment after a tap.
  useEffect(() => {
    if (!pleased) return
    const timer = setTimeout(() => setPleased(0), 1600)
    return () => clearTimeout(timer)
  }, [pleased])
  const tap = () => {
    const lines = LEVEL_LINES[setup.level - 1]
    setSaid((s) => {
      const n = s.text === lines[0] ? 1 : 0
      return { text: lines[n], n }
    })
    setPleased(Date.now())
  }
  return { text: said.text, happy: pleased > 0, tap }
}
