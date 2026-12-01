import type { Color } from '../lib/evaluation'
import type { Phase } from '../lib/phases'

const LABEL: Record<Phase, string> = { opening: 'Opening', middlegame: 'Middlegame', endgame: 'Endgame' }

/** Each side's accuracy in the phases the game reached, on its own colour, as its accuracy over the game is. */
export function PhaseAccuracy({ phases }: { phases: { phase: Phase; accuracy: Record<Color, number | null> }[] }) {
  const cell = (c: Color, accuracy: number | null) => (
    <span role="cell" className={`faceoff-score ${c}`}>
      {accuracy === null ? '–' : accuracy.toFixed(1)}
    </span>
  )
  return (
    <>
      <h2 className="rv-phases-title">Accuracy by phase</h2>
      <div className="rv-phase-rows" role="table" aria-label="Accuracy by phase, White then Black">
        {phases.map(({ phase, accuracy }) => (
          <div key={phase} className="faceoff-row" role="row">
            {cell('white', accuracy.white)}
            <span role="rowheader" className="faceoff-caption">
              {LABEL[phase]}
            </span>
            {cell('black', accuracy.black)}
          </div>
        ))}
      </div>
    </>
  )
}
