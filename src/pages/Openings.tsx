import { useCallback, useState } from 'react'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { ALL_OPENINGS, openingById, type LineState } from '../lib/courses'
import { COURSES } from '../lib/courses/index'
import { useImmersive } from '../lib/immersive'
import { loadProgress, saveProgress } from '../lib/puzzleStore'
import { openingAt, usePathname } from '../lib/router'
import type { Settings } from '../lib/settings'
import { useStoreVersion } from '../lib/syncBus'
import { About } from './openings/About'
import { Choose } from './openings/Choose'
import { Learn } from './openings/Learn'
import '../openings.css'

/**
 * Openings (/openings): choosing one, reading about it (/openings/evans-gambit), and playing its lines
 * (/openings/evans-gambit/castle). One still to come, or a line we don't know, shows the page before it.
 */
export function OpeningsPage({ settings, onOpenAnalysis }: { settings: Settings; onOpenAnalysis: () => void }) {
  const at = openingAt(usePathname())
  const phone = useMediaQuery('(max-width: 1140px)')
  const opening = openingById(at.opening)
  const course = opening && COURSES[opening.id]
  const line = course?.chapters.flatMap((c) => c.lines).find((l) => l.id === at.line)
  useImmersive(phone && Boolean(course))

  // Kept while you're in an opening, so coming back finds the list as it was.
  const [search, setSearch] = useState(ALL_OPENINGS)
  const [openings, setOpenings] = useState(() => loadProgress().openings)
  // A sync pass brought progress from the account.
  const version = useStoreVersion('puzzles')
  const [loaded, setLoaded] = useState(version)
  if (version !== loaded) {
    setLoaded(version)
    setOpenings(loadProgress().openings)
  }
  /** A line played (1) or known (2): it never goes back down. */
  const record = useCallback((key: string, state: LineState) => {
    const progress = loadProgress()
    if ((progress.openings?.[key] ?? 0) >= state) return
    const next = { ...progress.openings, [key]: state }
    saveProgress({ ...progress, openings: next })
    setOpenings(next)
  }, [])

  if (opening && course && line) return <Learn onOpenAnalysis={onOpenAnalysis} opening={opening} course={course} lineId={line.id} progress={openings} record={record} settings={settings} phone={phone} />
  if (opening && course) return <About key={opening.id} opening={opening} course={course} progress={openings} settings={settings} phone={phone} />
  return <Choose search={search} onSearch={setSearch} courses={COURSES} progress={openings} settings={settings} phone={phone} />
}
