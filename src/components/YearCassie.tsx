import type { ReactNode } from 'react'
import type { Mood } from '../lib/yearWords'

// Cassie's head on the cards of the year, by her mood: on a card she's black on white, on the feed the theme's own.

const HEAD = 'M4 4H22V15H39V4H61V15H78V4H96V100H4Z'

function eyes(mood: Mood, ink: string): ReactNode {
  const line = { fill: 'none', stroke: ink, strokeWidth: 6.5, strokeLinecap: 'round' as const }
  if (mood === 'glad') return <path {...line} d="M28 46q9-13 18 0M62 46q9-13 18 0" />
  if (mood === 'flat') return <path {...line} d="M28 42h18M62 42h18" />
  if (mood === 'tired')
    return (
      <>
        <path d="M29 40h16a8 9 0 0 1-16 0ZM63 40h16a8 9 0 0 1-16 0Z" />
        <path {...line} d="M27 40h20M61 40h20" />
      </>
    )
  return (
    <>
      <ellipse className="year-eye" cx="37" cy="42" rx="7.5" ry="11" />
      <ellipse className="year-eye" cx="71" cy="42" rx="7.5" ry="11" />
    </>
  )
}

export const Cassie = ({ mood, at = '', head = '#fff', ink = '#111' }: { mood: Mood; at?: string; head?: string; ink?: string }) => (
  <g transform={at} fill={ink}>
    <path d={HEAD} fill={head} />
    {eyes(mood, ink)}
  </g>
)
