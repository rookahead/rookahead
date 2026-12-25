import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { claimFounder, founderNo, keptBadges, useMyBadges } from '../lib/badges'
import { bannersNow, bannerSeen, closeBanner, keepPlace, nextFounder, type BannerKind } from '../lib/banners'
import { onAndroid } from '../lib/install'
import { loadTesters } from '../lib/testers'
import { logUse } from '../lib/usage'
import { BadgeMark } from './BadgeMark'
import { CROSS } from './PeopleIcons'
import { TestAppSteps } from './TestApp'
import { YearWay } from './YearWay'
import '../banners.css'

/** How long one stays, and one you went to yourself. */
const STAY_MS = 8000
const CHOSEN_MS = 16_000
/** How long "You're Founder #6" stays before the next one. */
const CLAIMED_MS = 3200

/**
 * Home's one place for banners (lib/banners.ts picks them): one at a time, moving on by itself, or by a swipe or the dots; ✕ closes the
 * one you're looking at. While Home is open nothing joins in front of the others, so what you're reading stays where it is.
 */
export function HomeBanners({ active }: { active: boolean }) {
  const mine = useMyBadges() ?? keptBadges()
  const [list, setList] = useState(() => bannersNow(mine))
  const [at, setAt] = useState(0)
  const [held, setHeld] = useState(false)
  const [chosen, setChosen] = useState(false)
  const [steps, setSteps] = useState(false)
  const [again, setAgain] = useState(0)
  const track = useRef<HTMLDivElement>(null)
  const gone = useRef(new Set<BannerKind>())
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined)
  const kind = list[at] as BannerKind | undefined

  // Away from Home the list is made anew. On it, one that turns up later (your badges have just arrived) goes last, and
  // an empty place stays empty until you're next here.
  useEffect(() => {
    const now = bannersNow(mine)
    if (!active) {
      gone.current.clear()
      setAt(0)
      return setList(now)
    }
    setList((had) => {
      const more = had.length ? now.filter((k) => !had.includes(k) && !gone.current.has(k)) : []
      return more.length ? [...had, ...more] : had
    })
  }, [active, mine])
  useEffect(() => keepPlace(list.length > 0), [list])

  // One taken out before it, or Home coming back: the same banner is still the one in view.
  useLayoutEffect(() => {
    const el = track.current
    if (el) el.scrollLeft = at * el.clientWidth
    // (Only then: going to another is a slide of its own.)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, active])

  useEffect(() => {
    if (active && kind) bannerSeen(kind)
  }, [active, kind])

  const go = (i: number) => {
    setAt(i)
    track.current?.scrollTo({ left: i * track.current.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }

  useEffect(() => {
    if (!active || held || steps || list.length < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = setTimeout(
      () => {
        setChosen(false)
        // Not behind a window, or in a tab nobody's looking at: tried again later.
        if (document.hidden || document.querySelector('dialog[open]')) setAgain((n) => n + 1)
        else go((at + 1) % list.length)
      },
      chosen ? CHOSEN_MS : STAY_MS,
    )
    return () => clearTimeout(t)
  }, [active, held, steps, list, at, chosen, again])
  useEffect(() => () => clearTimeout(settle.current), [])

  const drop = (k: BannerKind) => {
    const i = list.indexOf(k)
    if (i < 0) return
    gone.current.add(k)
    setList(list.filter((x) => x !== k))
    setAt(Math.max(0, Math.min(i < at ? at - 1 : at, list.length - 2)))
  }

  if (!list.length) return null
  return (
    <section
      className="home-banners"
      aria-label="For you"
      onPointerEnter={(e) => e.pointerType === 'mouse' && setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={(e) => e.target.matches(':focus-visible') && setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <div
        ref={track}
        className="hb-track"
        onTouchStart={() => setChosen(true)}
        onScroll={() => {
          clearTimeout(settle.current)
          settle.current = setTimeout(() => {
            const el = track.current
            if (el?.clientWidth) setAt(Math.min(list.length - 1, Math.round(el.scrollLeft / el.clientWidth)))
          }, 120)
        }}
      >
        {list.map((k, i) => (
          <div key={k} className="hb-slide" inert={i !== at}>
            {k === 'app' ? (
              <AppBanner
                onOpen={() => {
                  logUse('help', 'tap-app')
                  setSteps(true)
                }}
              />
            ) : k === 'founder' ? (
              <FounderBanner next={nextFounder(mine)} onGone={() => drop('founder')} />
            ) : (
              <YearWay onOpen={() => logUse('help', 'tap-year')} />
            )}
          </div>
        ))}
      </div>
      <button
        className="icon-btn hb-close"
        aria-label="Not now"
        onClick={() => {
          if (!kind) return
          closeBanner(kind, mine)
          drop(kind)
        }}
      >
        {CROSS}
      </button>
      {list.length > 1 && (
        <div className="hb-dots">
          {list.map((k, i) => (
            <button
              key={k}
              className={i === at ? 'on' : undefined}
              aria-label={`Banner ${i + 1} of ${list.length}`}
              aria-current={i === at || undefined}
              onClick={() => {
                setChosen(true)
                go(i)
              }}
            />
          ))}
        </div>
      )}
      {steps && (
        <TestAppSteps
          onClose={() => {
            setSteps(false)
            if (loadTesters().steps[2] === 'done') drop('app')
          }}
        />
      )}
    </section>
  )
}

/** The Android app: on a phone, what to do; on a computer, that there is one. */
function AppBanner({ onOpen }: { onOpen: () => void }) {
  return (
    <button className="hb-way hb-app" onClick={onOpen} aria-haspopup="dialog">
      <span className="hb-words">
        {onAndroid() ? (
          <>
            Get the <span>Rookahead app</span>
          </>
        ) : (
          <>
            Try our <span>Android app</span>
          </>
        )}
        <small>Just three steps</small>
      </span>
    </button>
  )
}

/** The founder badge, claimed at a tap: then it says so, and goes. */
function FounderBanner({ next, onGone }: { next: number; onGone: () => void }) {
  const [claim, setClaim] = useState<'busy' | 'failed' | number | null>(null)
  // The number it was shown with, as the next one's changes once this is claimed.
  const [offered] = useState(next)
  const got = typeof claim === 'number' ? claim : null
  const leave = useRef(onGone)
  useEffect(() => {
    leave.current = onGone
  })
  useEffect(() => {
    if (got === null) return
    const t = setTimeout(() => leave.current(), CLAIMED_MS)
    return () => clearTimeout(t)
  }, [got])
  return (
    <button
      className={`hb-way hb-founder ${got ? 'got' : ''} ${claim === 'busy' ? 'busy' : ''}`}
      disabled={claim === 'busy' || got !== null}
      onClick={() => {
        setClaim('busy')
        logUse('help', 'tap-founder')
        void claimFounder().then((ok) => setClaim((ok && founderNo()) || 'failed'))
      }}
    >
      <span className="hb-words" role="status">
        {got ? (
          <>
            You’re <span>Founder #{got}</span>
          </>
        ) : (
          <>
            You’re a valuable <span>member to us</span>
          </>
        )}
        <small>{got ? 'It’s on your profile now' : claim === 'failed' ? 'That didn’t work. Try again' : 'Claim your reward'}</small>
      </span>
      <span className="hb-badge" aria-hidden>
        <BadgeMark badge={{ kind: 'founder', no: got ?? offered }} />
      </span>
    </button>
  )
}
