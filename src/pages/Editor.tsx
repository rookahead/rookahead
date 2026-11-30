import { useEffect, useState } from 'react'
import { writePosition } from '../components/LoadGameDialog'
import { PageHeader } from '../components/PageHeader'
import { useMediaQuery } from '../hooks/useMediaQuery'
import type { Color } from '../lib/evaluation'
import { loadOpeningBook, type OpeningBook } from '../lib/openings'
import { navigate } from '../lib/router'
import type { Settings } from '../lib/settings'
import { readSetup, START, type Setup } from '../lib/setup'
import { Openings, SetUp, useSetUp } from './addGame/SetUp'

interface Props {
  settings: Settings
  /** The position is in the session: show it in Analysis. */
  onOpenAnalysis: () => void
}

interface EditorProps {
  settings: Settings
  book: OpeningBook | null
  value: Setup
  onChange: (value: Setup) => void
  orientation: Color
  onFlip: () => void
  onAnalyse: (fen: string) => void
}

/** The board editor at its own address: any position, set up and opened on the analysis board. */
export function EditorPage({ settings, onOpenAnalysis }: Props) {
  const phone = useMediaQuery('(max-width: 1000px)')
  const [book, setBook] = useState<OpeningBook | null>(null)
  const [value, onChange] = useState<Setup>(() => readSetup(`${START} w KQkq -`)!)
  const [orientation, setOrientation] = useState<Color>('white')
  useEffect(() => {
    void loadOpeningBook().then(setBook, () => {})
  }, [])
  const editor: EditorProps = {
    settings,
    book,
    value,
    onChange,
    orientation,
    onFlip: () => setOrientation((o) => (o === 'white' ? 'black' : 'white')),
    onAnalyse: (fen) => {
      if (!writePosition(fen)) onOpenAnalysis()
    },
  }
  return phone ? (
    <PhoneEditor {...editor} />
  ) : (
    <div className="analysis-page">
      <main className="layout">
        <SetUp {...editor} active title="Board editor" label="Analyse" cassie onBack={() => navigate('/board')} onDone={editor.onAnalyse} />
      </main>
    </div>
  )
}

/** The same card under the board, in one column. */
function PhoneEditor({ onFlip, onAnalyse, ...editor }: EditorProps) {
  const [picking, setPicking] = useState(false)
  const { board, card, fen, wrong } = useSetUp({ ...editor, onOpenings: () => setPicking(true) })
  return (
    <div className="editor-page">
      <PageHeader phoneOnly back="/board" phoneTitle="Board editor" />
      <main className="editor-layout">
        {board}
        <div className="editor-panel">
          {picking && editor.book ? (
            <>
              <Openings
                book={editor.book}
                onPick={(picked) => {
                  editor.onChange(readSetup(picked, editor.value) ?? editor.value)
                  setPicking(false)
                }}
              />
              <button className="btn ghost" onClick={() => setPicking(false)}>
                Cancel
              </button>
            </>
          ) : (
            <>
              {card}
              <button className="btn ghost" onClick={onFlip}>
                Flip board
              </button>
              <button className="btn accent-btn" disabled={Boolean(wrong)} onClick={() => onAnalyse(fen)}>
                Analyse
              </button>
            </>
          )}
        </div>
      </main>
    </div>
  )
}
