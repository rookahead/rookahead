import '@fontsource-variable/dm-sans'
import '@fontsource-variable/elms-sans'
import '@fontsource/dm-mono/400.css'
import '@fontsource/dm-mono/500.css'
import '@lichess-org/chessground/assets/chessground.base.css'
import '../pieces.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../index.css'
import './embed.css'
import { BOARD_THEMES } from '../components/Board'
import { paintPieces } from '../lib/pieceColors'
import { EmbedApp } from './EmbedApp'

// The pieces go with the embed's one board.
paintPieces(BOARD_THEMES.graphite)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <EmbedApp />
  </StrictMode>,
)
