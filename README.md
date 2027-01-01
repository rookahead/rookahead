<p align="center">
  <a href="https://rookahead.com">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/images/logo-dark.png">
      <img src="docs/images/logo-light.png" width="340" alt="Rookahead">
    </picture>
  </a>
</p>

<p align="center">
  <b>Play. Review. Get better.</b><br>
  A free chess app in your browser: play, solve puzzles and review your games with Stockfish 19. No limit, no paywall.
</p>

<p align="center">
  <a href="https://rookahead.com"><b>rookahead.com</b></a> ·
  <a href="https://rookahead.com/blog">Blog</a> ·
  <a href="https://rookahead.com/blog/whats-new">What's new</a> ·
  <a href="https://discord.gg/ebm3NZNHZH">Discord</a> ·
  <a href="https://www.youtube.com/@rookahead">YouTube</a> ·
  <a href="https://rookahead.com/donate">Donate</a>
</p>

<p align="center">
  <img src="docs/images/review.png" alt="Rookahead reviewing Morphy's Opera Game: 16.Qb8+ is Brilliant" width="900">
</p>

## What it does

### Play

- **Online.** Rapid and classical games against real people, through your Lichess account.
- **With a friend.** Send a link and play. They don't need an account.
- **Against the computer.** Eight levels, from 400 to 2600, with or without a clock.
- **With a coach.** Cassie stops you when a move goes wrong, says why and lets you take it back.

### Review

- **Game review.** Bring in your games by Chess.com or Lichess username, or paste a PGN. Every move gets a verdict, from Legendary to Blunder, and each side gets an accuracy.
- **Explain.** See why a move was good or bad, with the better line played out on the board.
- **Analysis board.** Any position, PGN or FEN, with up to five engine lines.
- **Share.** Send a game or a single move as a link, an image, a GIF or an embedded board.

### Get better

- **Puzzles.** Rated puzzles, Puzzle Sprint, a daily puzzle, and puzzles made from the mistakes in your own games.
- **Openings.** Learn the Evans Gambit, Giuoco Piano, Scotch Game, Jobava London and Caro-Kann, line by line.
- **Bootcamp.** One live board for up to eight people, for a coach and students or a group of friends. Needs a computer.
- **Feed and leaderboard.** Post your best moves and see how everyone else is doing.

### Free, with no limit

- **It runs on your own device.** Stockfish 19 works in your browser, not on a server, which is why reviews can be free and unlimited.
- **Accounts are optional.** Reviews, puzzles, openings and the computer all work without one. A free account keeps your progress on every device and adds friends, messages and the feed.

<p align="center">
  <img src="docs/images/home.png" alt="Rookahead's home page" width="900">
</p>

## How moves are graded

The rules behind every verdict are written down in [`docs/rulebook.md`](docs/rulebook.md), and [`src/lib/classify.ts`](src/lib/classify.ts) follows them. The blog explains them with examples: [How Rookahead grades a move](https://rookahead.com/blog/how-rookahead-grades-a-move) and [What counts as a sacrifice](https://rookahead.com/blog/what-counts-as-a-sacrifice).

## Support Rookahead

Rookahead is free for everyone, and every feature stays free. If it helps your chess, you can help keep it going:

- [rookahead.com/donate](https://rookahead.com/donate) (UPI in India)
- [GitHub Sponsors](https://github.com/sponsors/rookahead)
- [Buy Me a Coffee](https://buymeacoffee.com/bijoyv9i)

Starring the repo, sharing Rookahead with a friend and [reporting bugs](https://github.com/rookahead/rookahead/issues) help too. Come and talk chess on [Discord](https://discord.gg/ebm3NZNHZH).

## Development

### Running it

```bash
npm install     # also copies the Stockfish builds into public/engine/
npm run dev     # http://localhost:5173
```

Requires Node 20+. It starts on the **Lite** engine, a 2 MB network that loads instantly (still far stronger than any human).
Pick **Full** in Settings for the strongest analysis: that downloads the ~100 MB network once, and the browser caches it after that.

#### Multi-threading

Multi-threaded WASM needs `SharedArrayBuffer`, which browsers only allow on *cross-origin isolated* pages.
The dev and preview servers send the required headers (see `vite.config.ts`):

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

If you host the built `dist/` elsewhere, send those two headers too, or the app falls back to a single thread.

### How moves are classified

Rookahead's own rules for every verdict live in [`docs/rulebook.md`](docs/rulebook.md); `src/lib/classify.ts` follows them.
The opening book is Lichess's CC0 opening list (`src/data/openings.json`).

- **Accuracy** — Lichess's open formula (volatility-weighted and harmonic means of per-move accuracy)

To rebuild the opening book: `node scripts/build-openings.mjs <dir with a.tsv … e.tsv>` from
https://github.com/lichess-org/chess-openings.

### Keyboard

| Key | Action |
| --- | --- |
| ← / → | Previous / next move |
| ↑ / Home | Start of the game |
| ↓ / End | End of the current line |
| F | Flip the board |
| L | Toggle the engine |
| Space | Play through the moves |

### Scripts

| Command | |
| --- | --- |
| `npm run dev` | Dev server |
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Serve the build (with isolation headers) |
| `npm test` | Unit tests (Vitest) |
| `npm run lint` | Lint (oxlint) |

Set `localStorage.setItem('rookahead.debug', '1')` in the browser console to log all UCI traffic.

### Layout

```
src/
  engine/Engine.ts        Stockfish worker wrapper: UCI, one-search-at-a-time queue, cancellation
  hooks/useAnalysis.ts    Live analysis (with per-position cache) and full-game review
  hooks/useEngine.ts      Engine lifecycle
  lib/tree.ts             Game tree (main line + variations), PGN import/export
  lib/uci.ts              UCI "info" line parser
  lib/evaluation.ts       Score conversion, win %, formatting
  lib/chesscom.ts         Chess.com public API client
  components/             Board (Chessground), eval bar & graph, move list, engine lines, dialogs
```

## Licences

Rookahead is free software under the **GNU General Public License v3.0 or later** (see `LICENSE`).

It builds on Stockfish.js (GPL-3.0) and Chessground (GPL-3.0-or-later), so anyone serving the app must also offer its source under the GPL.
Explain's board ideas (`src/lib/ideas.ts`) follow the rules of what'sthisposition (GPL-3.0). Whether a sacrifice is Legendary is up to [Maia-3](https://github.com/CSSLab/maia3) (AGPL-3.0, `src/maia/LICENSE`), run with ONNX Runtime Web (MIT). The opening book comes from Lichess's chess-openings (CC0), and the Elms Sans, Cabin, DM Sans and DM Mono fonts are under the SIL Open Font License.
