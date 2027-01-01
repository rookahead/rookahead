import { depthOfReview, type PositionEval } from '../hooks/useAnalysis'
import { SEARCH_VERSION } from './backup'
import { classifyGame, RULES_VERSION, sacrificesIn, type GameReport } from './classify'
import { foundBy, unsettled, WAIT_MS, withFound } from './hardToFind'
import { backToBackBySide } from './medals'
import { MISTAKES } from './mistakes'
import { loadOpeningBook } from './openings'
import { decodeScore, loadReviews, saveReviews, type CachedReview } from './reviewCache'
import type { Color } from './evaluation'
import { decodeShare, encodeShare, fromSharedGame, toSharedGame } from './share'
import { mainline, type MoveNode, type PgnHeaders } from './tree'
import type { Score } from './uci'

/**
 * A saved review keeps, beside its share token, what the verdicts need from the engine that the token
 * leaves out: the start of each position's line and the second-best move's score. With them a review
 * graded under older rules is graded again at once, with no engine. One string per main-line position:
 * "e2e4 e7e5 g1f3 b8c6|31", the score in centipawns or "#-3" for a mate, White POV; empty without one.
 * Before a Brilliant move there's a third part: how many in a hundred would find it (hardToFind.ts).
 */
export type ReviewLines = string[]

/** How much of each line the verdicts read (classify.ts walks the engine's line four plies). */
const PV_PLIES = 4
/** Kept where you or they went wrong: enough for a tactic of five moves (lib/mistakeLine.ts). */
const MISSED_PLIES = 12

function encodeScore(score: Score | undefined): string {
  if (!score) return ''
  return score.type === 'mate' ? `#${score.value}` : String(score.value)
}

/** The lines to save with a finished review, one per position of `line`. */
export function reviewLines(line: MoveNode[], evals: Record<string, PositionEval>, report?: GameReport): ReviewLines {
  return line.map((n, i) => {
    const next = line[i + 1] && report?.moves[line[i + 1].id]?.cls
    const e = evals[n.fen]
    return e ? `${e.pv.slice(0, next && MISTAKES.has(next) ? MISSED_PLIES : PV_PLIES).join(' ')}|${encodeScore(e.second)}${e.found && e.found.uci === line[i + 1]?.uci ? `|${e.found.by}` : ''}` : ''
  })
}

/**
 * What's saved of a review that has just finished. `depth` is what it ran at if its positions don't say. One that
 * couldn't tell in time how hard a Brilliant move was to find is saved as if under older rules, so it's graded again.
 */
export async function finishedReview(line: MoveNode[], headers: PgnHeaders, orientation: Color, evals: Record<string, PositionEval>, report: GameReport, depth: number): Promise<CachedReview> {
  const reviewed = { evals, report, depth: depthOfReview(evals) ?? depth }
  return {
    token: await encodeShare(toSharedGame(line, headers, orientation, reviewed)),
    white: headers.White ?? '',
    black: headers.Black ?? '',
    accuracy: report.accuracy,
    brilliant: { white: sacrificesIn(report.counts.white), black: sacrificesIn(report.counts.black) },
    backToBack: backToBackBySide(line, report),
    at: Date.now(),
    rules: unsettled(line, evals) ? RULES_VERSION - 1 : RULES_VERSION,
    search: SEARCH_VERSION,
    lines: reviewLines(line, evals, report),
  }
}

/** Is this review graded under older rules? */
export const isStale = (review: CachedReview) => review.rules !== RULES_VERSION

/** Was this review saved before medals? Grading it again from its lines finds them. */
const beforeMedals = (review: CachedReview) => !review.backToBack

/** Was this review searched an older way? Only the engine can bring it up to date. */
export const isOutdated = (review: CachedReview) => review.search !== SEARCH_VERSION

/**
 * Grades a saved review again under today's rules, from what it saved: no engine. Null when it can't
 * (saved before reviews kept their lines, or damaged), and the game has to be reviewed again. Not `complete` when
 * it couldn't tell in time how hard a Brilliant move was to find: fit to show, but to be graded again another time.
 */
export async function regrade(review: CachedReview, isBook: (fen: string) => boolean, ask = foundBy, wait = WAIT_MS): Promise<{ review: CachedReview; report: GameReport; complete: boolean } | null> {
  if (!review.lines) return null
  const shared = await decodeShare(review.token)
  if ('error' in shared || !shared.review) return null
  const { tree, evals } = fromSharedGame(shared)
  const line = mainline(tree)
  if (review.lines.length !== line.length) return null
  line.forEach((node, i) => {
    const e = evals[node.fen]
    if (!e) return
    const [pv, second, by] = review.lines![i].split('|')
    if (pv) e.pv = pv.split(' ')
    e.second = decodeScore(second ?? '')
    if (by && line[i + 1]?.uci) e.found = { uci: line[i + 1].uci!, by: Number(by) }
  })
  const { evals: judged, all } = await withFound(line, evals, ask, wait)
  const report = classifyGame(line, judged, isBook)
  const token = await encodeShare({ ...shared, review: { ...shared.review, classes: line.slice(1).map((n) => report.moves[n.id]?.cls ?? 'good') } })
  return {
    report,
    complete: all,
    review: {
      ...review,
      token,
      accuracy: report.accuracy,
      brilliant: { white: sacrificesIn(report.counts.white), black: sacrificesIn(report.counts.black) },
      backToBack: backToBackBySide(line, report),
      // Newer than the copy graded under older rules, so it's the one that syncs.
      at: Date.now(),
      rules: RULES_VERSION,
      lines: review.lines.map((kept, i) => {
        const found = judged[line[i].fen]?.found
        const [pv, second = ''] = kept.split('|')
        return found && found.uci === line[i + 1]?.uci ? `${pv}|${second}|${found.by}` : kept
      }),
    },
  }
}

let regrading = false

/**
 * Grades every saved review left from older rules (or from before medals) again, in the background, so Home's
 * counts, medals and the Brilliant page follow at once. Reviews too old to have their lines wait until they're opened.
 */
export async function regradeStale(): Promise<void> {
  if (regrading) return
  const stale = Object.entries(loadReviews()).filter(([, r]) => (isStale(r) || beforeMedals(r)) && r.lines)
  if (!stale.length) return
  regrading = true
  try {
    const { isBook } = await loadOpeningBook()
    const updated: Record<string, CachedReview> = {}
    for (const [key, r] of stale) {
      const done = await regrade(r, isBook)
      if (done?.complete) updated[key] = done.review
    }
    // A review saved again meanwhile (reviewed afresh, or synced in) is newer than ours: keep it.
    const now = loadReviews()
    for (const [key, r] of stale) if (now[key]?.at !== r.at) delete updated[key]
    if (Object.keys(updated).length) saveReviews(updated)
  } finally {
    regrading = false
  }
}
