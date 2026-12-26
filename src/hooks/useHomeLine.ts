import { useEffect, useRef, useState } from 'react'
import { homeLines, keepSaid, loadSaid, nextLine, type HomeFacts, type HomeLine } from '../lib/homeLines'

/** How long one of the coach's lines stays before the next, ms. */
const LINE_MS = 20_000
/** When the coach last moved on a line, ms. */
let lastStep = 0

/**
 * What the coach is saying on Home: the next line each time Home opens, then a new one every LINE_MS while it's on
 * screen. `facts` is null while your games are on their way.
 */
export function useHomeLine(active: boolean, facts: HomeFacts | null): HomeLine | null {
  const latest = useRef(facts)
  useEffect(() => {
    latest.current = facts
  })
  const [said, setSaid] = useState<{ id: string; turn: number } | null>(null)
  const ready = facts != null
  useEffect(() => {
    if (!active || !ready) return
    const step = () => {
      if (!latest.current) return
      lastStep = Date.now()
      const next = nextLine(latest.current, loadSaid())
      keepSaid(next.said)
      setSaid({ id: next.line.id, turn: next.said.turn })
    }
    // Once per visit, however many times the page wakes on the way in.
    if (Date.now() - lastStep > 2000) step()
    const timer = setInterval(() => document.visibilityState === 'visible' && step(), LINE_MS)
    return () => clearInterval(timer)
  }, [active, ready])
  if (!facts) return null
  // Before the first step (and once a line stops being true), the one that comes next.
  return (said && homeLines(facts, said.turn).find((l) => l.id === said.id)) ?? nextLine(facts, loadSaid()).line
}
