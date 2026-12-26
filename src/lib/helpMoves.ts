import type { MoveClass } from './classify'
import { checkmatedScore } from './evaluation'
import { addLine, addMove, createTree, mainline, pathTo, ROOT_ID, type GameTree } from './tree'
import type { Score } from './uci'

// The moves Become a contributor asks about, from real games: ones the coach has little to say on (coach), and ones whose
// verdict could be argued with (verdict). `id` is the game's last four digits and the move's number in it, counting both
// sides; the answers name it (schema.sql, help_answers), so an id is never used again for another move.

export interface HelpMove {
  id: string
  san: string
  /** The engine's line from after the move. */
  next: string
  /** The engine's line instead of the move, when it had a better one. */
  better?: string
}
export interface CoachMove extends HelpMove {
  /** What the coach said about it when the list was made. */
  says: string
}
export interface VerdictMove extends HelpMove {
  verdict: MoveClass
}

export const COACH_MOVES: CoachMove[] = [
  { id: '3644-26', san: 'Rc8', says: 'A quiet move. That’s fine too.', next: 'b1c3 c6e7 a1b1 d6d5 e4e5 f6h7' },
  { id: '0336-21', san: 'Re1', says: 'Not exciting, but it works.', next: 'g8e7 c3e2 e7g6 e2g3 e8g8 c1b2' },
  { id: '0336-31', san: 'Ba3', says: 'Quiet, but nothing beats it.', next: 'a6a5 e4e5 c6b4 b1b3 c8f5 e5d6' },
  { id: '8142-33', san: 'Na4', says: 'Not exciting, but it works.', next: 'f6d5 d3e4 e7a3 c1c2 c8d7 e4d5' },
  { id: '4612-22', san: 'g6', says: 'Nothing flashy. Just the best move.', next: 'c1g5 d6e7 b3b4 f6e8 g5e7 d7e7' },
  { id: '3644-34', san: 'Ne7', says: 'Not exciting, but it works.', next: 'f3g5 h8g8 g5h7 e7d5 h6g5 d5f4' },
  { id: '8278-40', san: 'h5', says: 'Nothing flashy. Just the best move.', next: 'f1e2 f3f2 f5g3 g6f7 d5f7 f2f7' },
  { id: '3644-72', san: 'Ng5', says: 'Nothing fancy, nothing wrong.', next: 'e3d3 g5e6 d4e6 f7e6 c1c2 c3d5' },
  { id: '8142-15', san: 'Qe2', says: 'Not exciting, but it works.', next: 'b7b5 c4b3 g8f6 e4e5 d6e5 f3e5' },
  { id: '1476-46', san: 'f5', says: 'Nothing flashy. Just the best move.', next: 'c2c4 d6d5 c4d5 c8d7 f1e1 g6a6' },
  { id: '9938-49', san: 'Qd2', says: 'Quiet, but nothing beats it.', next: 'b8b3 d1e1 e8b8 g2e4 e7f8 h1f1' },
  { id: '4612-24', san: 'h5', says: 'Nothing fancy, nothing wrong.', next: 'c1g5 f6h7 g5d8 d7d8 f1e1 f7f5' },
  { id: '2174-42', san: 'Kf8', says: 'Nothing fancy, nothing wrong.', next: 'c1b2 g8g6 f6c3 a8e8 b1a3 e8e4' },
  { id: '9764-49', san: 'c3', says: 'Quiet, but nothing beats it.', next: 'f7f6 h2h3 c6d5 d3g3 d5f7 f1a1' },
]

export const VERDICT_MOVES: VerdictMove[] = [
  { id: '0336-45', san: 'Rxe5', verdict: 'brilliant', next: 'd7f7 d1c2 h7g8 e5e6 d6d5 h5f6' },
  { id: '3644-80', san: 'Nxb2', verdict: 'great', next: 'b3b2 e6b6 g3f2 b6b7 f2d4 c8c4' },
  { id: '2974-36', san: 'Bg4', verdict: 'brilliant', next: 'c6f6 d5f6 f2f3 g4e6 c1f4 b8e8' },
  { id: '8142-71', san: 'Ba1', verdict: 'great', next: 'f7f6 d8d7 f6f7 d7d6 f7f6' },
  { id: '9764-55', san: 'Qe4', verdict: 'miss', next: 'f7f6 e4e3 c4f7 g2g4 f7d7 e3e4', better: 'd4f6 d8c8 c2d2 c4a6 f6g5 a6c4' },
  { id: '3042-38', san: 'Rd8', verdict: 'great', next: 'c3e4 c8f5 f1g2 f5e4 g2e4 d8d6' },
  { id: '8036-21', san: 'Bxf7+', verdict: 'blunder', next: 'e8f7 d1b3 d6d5 b3c3 h8e8 f1e1', better: 'a1c1 c3a5 d1a4 c8g4 c4d5 a5b6' },
  { id: '0042-19', san: 'e5', verdict: 'great', next: 'f6d7 e5d6 e7f6 c3d5 e8g8 d5c7' },
  { id: '3644-28', san: 'Kh8', verdict: 'inaccuracy', next: 'c1f4 g7g5 f4g3 f6h5 c3d5 h5g3', better: 'c6e7 c1f4 d6d5 e4e5 f6h7 c3a4' },
  { id: '9938-39', san: 'a3', verdict: 'great', next: 'f8e8 e3d2 b3c2 d1e1 d8b6 d2c2' },
  { id: '0694-16', san: 'Qxb5', verdict: 'great', next: 'b1c3 b5b6 c1f4 d6f4 c3d5 f4h2' },
  { id: '8142-63', san: 'Qa7', verdict: 'great', next: 'c8a8 a7c5 a8c8 c5a7' },
  { id: '3042-46', san: 'Nb4', verdict: 'mistake', next: 'e4b7 a8e8 h1d1 d6h6 h2h4 b4c2', better: 'a8e8 e4c6 d6c6 h1c1 c6e6 c1c3' },
  { id: '1476-30', san: 'Bxd1', verdict: 'great', next: 'g6h8 d1h5 b2f6 g7f6 g3g4 d8g8' },
]

/**
 * The games they're from, whole, by the first half of a move's id: nobody can judge a move without what led to it.
 * `evals` has the engine's score of every position from the start on, as White sees it: in centipawns, M3 a mate, # mated.
 */
const GAMES: Record<string, { moves: string; evals: string }> = {
  '0042': {
    moves: 'e4 c5 d4 cxd4 c3 dxc3 Nxc3 d6 Nf3 Nf6 Bc4 Nc6 O-O e6 Qe2 a6 Rd1 Be7 e5 Nd5 Nxd5 exd5 Bxd5 O-O exd6 Bxd6 Bf4 Kh8 Bxc6 bxc6 Bxd6 Re8 Qc4 Bb7 Qxf7 Qc8 Be5 Rg8 Qh5 c5 Ng5 Qf5 Nf7+',
    evals: '26 27 44 6 11 -22 -16 -27 -16 -24 20 -10 19 -14 2 0 7 14 221 241 342 307 278 281 285 256 292 -1 562 549 649 628 679 616 886 835 954 898 1141 791 M3 M2 M2 1292',
  },
  '0336': {
    moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Bc5 d4 exd4 O-O d6 cxd4 Bb6 h3 h6 Nc3 a6 Re1 Nge7 Ne2 O-O Nf4 Kh7 Rb1 Ng6 Nh5 Qe7 Ba3 Rb8 e5 Be6 exd6 Qd7 d5 cxd6 dxe6 fxe6 Rxb6 Nge5 Nxe5 Nxe5 Rxe5 Qa4 Qxa4',
    evals: '26 27 22 23 44 28 10 -6 -3 -7 49 26 43 45 39 32 35 39 56 55 108 54 58 52 59 80 85 89 96 82 131 146 487 440 620 614 581 639 767 727 841 912 1342 1189 1368 1354 3796 2608',
  },
  '0694': {
    moves: 'e4 e5 f4 d5 exd5 c6 dxc6 Nxc6 Bb5 exf4 Nf3 Bd6 O-O Qb6+ d4 Qxb5 Nc3 Qb6 Re1+ Nge7 Kh1 O-O Nd5 Nxd5',
    evals: '26 27 22 -54 -27 -32 20 -39 -41 -58 -52 -54 -55 -336 -399 -418 -354 -415 -361 -426 -403 -459 -475 -745 -740',
  },
  '1476': {
    moves: 'd4 e5 dxe5 Nc6 Nf3 Qe7 e3 Nxe5 Nxe5 Qxe5 Nd2 d5 Nf3 Qe7 Be2 Bg4 O-O O-O-O b3 Qf6 Rb1 Bd6 Bb2 Qg6 g3 Nf6 Ne5 Bxe2 Nxg6 Bxd1 Nxh8 Rxh8 Bxf6 Bf3 Bxg7 Rg8 Bh6 Rg6 Bf4 h5 h4 d4 Bxd6 cxd6 exd4 f5 Rfe1 f4 Re8+ Kd7 Rbe1 fxg3 fxg3 Rxg3+ Kf2 Rh3 R1e7+ Kc6 a4 Bg4 b4 Rf3+ Kg2 Rc3 b5+ Kd5 Rxb7 Rxc2+ Kg3 Rc3+ Kf4 Rf3+ Kg5 Rf5+ Kg6 Rf4 Rxa7 Rxd4 b6 Rb4 b7 Kc5 b8=Q',
    evals: '26 22 128 110 115 133 173 41 41 -3 6 -13 -5 2 152 26 219 37 144 46 89 90 145 162 214 14 89 -97 17 51 41 46 521 107 257 259 231 172 204 184 356 174 481 469 455 485 485 494 559 591 584 538 542 545 568 577 593 516 558 372 405 401 456 385 407 419 415 484 491 466 488 545 576 578 613 610 612 640 740 801 793 832 880 817',
  },
  '2174': {
    moves: 'g4 e5 Bg2 d5 e3 Nc6 b3 Bd6 Bb2 d4 Bxc6+ bxc6 exd4 exd4 Bxd4 Nf6 g5 Ng4 h3 Ne5 f4 Ng6 Bxg7 Qe7+ Qe2 Qxe2+ Nxe2 Rg8 Bf6 Nxf4 Nxf4 Bxf4 h4 Bg3+ Kd1 Bg4+ Kc1 Bf3 Rh3 Bd6 Rxf3 Kf8 Nc3 Re8 Kb2 Be5 Bxe5 Rxe5 Raf1 Ke8 Rxf7 Rf8 Rxf8+',
    evals: '26 -122 -83 -86 -74 -174 -172 -239 -54 -116 -131 -123 -125 -114 -135 -154 -63 -159 27 -11 112 121 108 106 133 111 159 156 160 171 155 198 181 201 264 255 334 383 614 592 643 620 668 648 647 678 731 732 730 736 839 803 1346 1341',
  },
  '2974': {
    moves: 'e4 e5 Nf3 Nc6 Nc3 Nf6 d4 exd4 Nxd4 Bb4 Nxc6 bxc6 Bd3 d5 a3 Bxc3+ bxc3 dxe4 Qe2 O-O Bxe4 Nxe4 O-O Nxc3 Qc4 Nd5 Qxc6 Be6 Rd1 Qf6 Rb1 Rab8 Rxb8 Rxb8 c4 Bg4 Rxd5 Qxc6',
    evals: '26 27 22 23 44 14 8 5 -4 10 7 3 3 5 8 -65 -73 -73 -70 -235 -118 -612 -589 -592 -553 -590 -580 -582 -581 -587 -613 -577 -530 -526 -514 -536 -538 -1069 -1028',
  },
  '3042': {
    moves: 'd4 e5 dxe5 Nc6 Nf3 Qe7 Bf4 Qb4+ Bd2 Qxb2 Bc3 Bb4 Bxb4 Nxb4 Nd4 c5 Nb3 Nxc2+ Kd2 c4 Qxc2 Qxc2+ Kxc2 cxb3+ axb3 Ne7 e3 O-O Nc3 Nc6 f4 Nb4+ Kd2 Nc6 g3 d6 exd6 Rd8 Ne4 Bf5 Bg2 Bxe4 Bxe4 Rxd6+ Ke2 Nb4 Bxb7 Rad8 Rhd1 Rxd1 Rxd1 Rxd1 Kxd1 Kf8 Kd2 Ke7 Kc3 Nc6 Bxc6 Kd6 Bg2 Kc5 h3 Kb5 Bd5 f6',
    evals: '26 22 128 110 115 133 173 156 185 174 221 -467 -522 -580 -601 -672 -589 -726 -714 -833 50 33 37 50 32 41 70 28 86 70 158 149 170 21 171 18 13 7 13 15 19 -18 29 6 47 11 210 205 261 271 249 234 272 274 270 268 298 244 543 577 572 564 584 548 571 571 587',
  },
  '3644': {
    moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5 O-O h6 c3 a5 Bb3 d6 h3 O-O Bc2 Re8 d4 Bb6 Re1 exd4 cxd4 Bd7 a3 Rc8 Nc3 Kh8 Qd3 g6 Bxh6 Nh7 Nd5 Ne7 Nxb6 cxb6 Rac1 Ng8 Bf4 Bc6 d5 Bd7 Bxd6 Qf6 Bg3 Qxb2 Qd4+ Qxd4 Nxd4 Ngf6 f3 Ng5 Bh4 Ngh7 e5 Nxd5 Be4 Nc3 Bxb7 Rc7 Ba6 b5 Re3 b4 axb4 axb4 Bg3 Bc8 Bxc8 Rcxc8 Kh2 Ng5 Rc2 Ne6 Nxe6 Rxe6 Rb2 Nd1 Reb3 Nxb2 Rxb2 Rb8 f4 Kg7 Be1 b3 Bc3 Kf8 g4 Ke7 f5 gxf5 gxf5 Rc6',
    evals: '26 27 22 23 44 28 26 12 16 3 22 26 121 19 11 -10 21 3 14 10 17 19 6 0 94 91 99 105 195 138 580 578 574 533 627 590 612 492 529 536 641 622 668 631 702 546 562 531 522 515 529 506 585 589 596 180 159 41 292 296 432 321 402 170 181 91 78 74 154 75 63 50 49 10 10 20 106 -253 -351 -365 -395 -364 -223 -468 -237 -492 -454 -506 -398 -530 -352 -532 -535 -533 -537',
  },
  '4612': {
    moves: 'e4 d5 Nc3 d4 Nce2 e5 Ng3 c5 d3 Nc6 a3 Nf6 Be2 Be6 b3 Qd7 Nf3 Bd6 O-O O-O-O Nh4 g6 Nf3 h5 Ng5 h4 Nh1 h3 g3 Ng4 Bxg4 Bxg4 Qe1 f6 f3 Bh5 g4 Bxg4 fxg4 Qxg4+ Ng3 fxg5 Kh1 Rdf8 Bd2 Rf3 Rxf3 Qxf3+ Kg1 Qg2#',
    evals: '26 27 64 -36 -27 -45 -49 -48 2 -72 -81 -91 -75 -83 -60 -100 -67 -62 -44 -61 -30 -104 -100 -117 -70 -114 -123 -121 -90 -97 393 -102 -96 -208 -178 -183 -201 -156 -84 -84 -58 -387 -350 -583 -554 -610 -542 M-2 M-1 M-1 #',
  },
  '8036': {
    moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Nc3 Nxe4 O-O Nxc3 bxc3 Bxc3 Ba3 d6 Bxf7+ Kxf7 Qb3+ d5 Qxc3 Re8 Qd3 Kg8 Rfe1 Rxe1+ Rxe1 Bg4 Nd2 Qg5 Nb3 Bf5 Qf3 Be4 Qh3 Qf6 f3 Bf5 Qg3 Rc8 Nc5 b6 Na6 Qxd4+ Kh1 Qc3 Bc1 Nd4 Bh6 Ne6 Rc1 Qf6 Be3 c5 Qd6 Rd8 Qc6 d4 Bf2 Bd3 Nc7 Nxc7 Qxc7 Re8 Qxa7 Qf4 Rg1 h6 Qxb6 Re2 Qxc5 Rxf2 a4 Rf1 a5 Rxg1+ Kxg1 Qe3+',
    evals: '26 27 22 23 44 28 10 4 15 16 10 6 9 -61 -50 -27 19 14 111 208 309 29 32 24 39 39 63 -36 -37 -52 26 34 38 -56 -54 -70 -54 -108 -103 -127 -77 -113 -125 -122 -118 -273 -237 -278 -254 -322 -221 -263 -242 -435 -356 -441 -420 -548 -531 -589 -580 -584 -590 -650 -552 -589 -446 -474 -343 -342 -67 -282 -68 -73 -97 -520 -595 -575 -464 M-3 M-2 M-2 M-1',
  },
  '8142': {
    moves: 'e4 c5 d4 cxd4 c3 dxc3 Nxc3 d6 Nf3 e6 Bc4 a6 O-O Be7 Qe2 Nf6 Rd1 Qc7 b3 O-O Bf4 Nbd7 e5 dxe5 Nxe5 Nxe5 Bxe5 Qc6 Rac1 Rd8 Bd3 Qe8 Na4 Nd5 Qh5 g6 Qf3 Bd6 Bb2 b5 Nc3 Bb7 Ne4 Be7 Bf1 f5 Ng3 Rab8 Qe2 Qf7 Be5 Bd6 Bb2 Rbc8 a4 b4 Qd2 Bf4 Rxc8 Rxc8 Qd4 e5 Qa7 Ra8 Qc5 Rc8 Qa5 Rc2 Qd8+ Kg7 Ba1 Rc1 Rxc1 Bxc1 Bxe5+ Kh6 Qh4#',
    evals: '26 27 44 6 11 -22 -16 -27 -16 -24 1 -5 -3 -11 -6 2 15 1 23 -253 -88 -117 -4 -34 -49 -34 -25 -23 8 48 92 24 14 4 5 -48 -16 -120 109 117 351 26 23 3 -7 -12 55 -212 -133 -171 -80 -113 -96 -152 -88 -153 -51 -153 0 0 0 0 0 0 0 0 47 13 163 -22 0 0 638 581 655 629 M1 #',
  },
  '8278': {
    moves: 'd4 e5 dxe5 Nc6 e6 fxe6 e4 e5 Nc3 Nf6 Bg5 h6 Bh4 Bb4 Ne2 O-O Qd3 d6 a3 Ba5 O-O-O Qe8 Bxf6 Rxf6 Nd5 Rf8 f3 Be6 g4 Bxd5 Qxd5+ Kh8 Ng3 Rxf3 Nf5 Bb6 h4 Qg6 g5 h5 Bb5 Rf4 Bxc6 bxc6 Qxc6 Re8 Rdf1 Qf7 Kb1 g6 Rxf4 exf4 Nh6 Qe7 Re1 f3 Qc3+ Kh7 Qxf3 Rf8 Qc3 Bf2 Re2 Bxh4 e5 Bxg5 exd6 Qxe2 Qxc7+ Kxh6',
    evals: '26 22 128 110 115 -16 -30 -31 29 8 38 -18 66 -19 -25 -24 -9 -21 -11 -29 -16 -8 -9 -29 -35 -126 -7 -23 -3 -55 -25 -27 -1 -18 -19 -62 -46 -74 21 17 0 -65 -36 -131 -138 -125 -48 -116 -43 -149 -175 -98 -152 -209 -146 -254 0 0 6 0 16 6 2 -432 -479 -592 -610 -867 -999 -1071 -1094',
  },
  '9764': {
    moves: 'e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5 Bd3 Nc6 O-O Bg4 Re1 Be7 Bxe4 dxe4 Rxe4 Bxf3 Qxf3 Nxd4 Qd1 Ne6 Qe1 O-O Nc3 Bf6 Bd2 Nc5 Re2 Qd7 Rd1 Rad8 Be3 Qc6 Red2 Bxc3 bxc3 Rxd2 Qxd2 Ne4 Qd3 Nxc3 Rf1 Nxa2 Bd4 Rd8 c3 Qd5 Qc2 Qc4 Re1 g6 Qe4 Nxc3 Rc1 Ne2+',
    evals: '26 27 22 23 42 35 40 44 41 35 41 42 46 45 49 45 16 -16 -11 -9 -7 -17 -12 -17 -16 -33 -31 -34 -27 -57 -5 -13 23 0 4 -10 1 -84 -88 -84 -30 -35 -22 -146 -142 -172 -67 -246 -126 -132 49 -311 -293 -280 216 20 M2 -1276 -1252',
  },
  '9938': {
    moves: 'e4 e5 Nf3 d6 d4 exd4 Nxd4 Be7 Nc3 Nf6 Be3 O-O f3 c5 Nde2 Nc6 Qd2 a6 O-O-O b5 g4 b4 Nd5 Nxd5 exd5 Ne5 Bg2 a5 h3 a4 f4 Nc4 Qd3 Nxe3 Qxe3 c4 g5 b3 a3 bxc2 Kxc2 Bf5+ Kc1 Rb8 Nc3 Qd7 h4 Rfe8 Qd2 Rb7 h5 Reb8 Be4 Rxb2 Qxb2 Rxb2 Kxb2 Qb7+ Kc2 Qb3+ Kd2 Qb2+ Ke3 Qxc3+ Ke2',
    evals: '26 27 22 23 47 53 55 57 53 61 71 34 34 -16 59 62 66 40 128 121 99 -85 -83 -61 -86 -179 -197 -414 -404 -609 -441 -533 -562 -561 -373 -426 -75 -262 -107 -136 -53 -228 -150 -184 -63 -128 -88 -240 -281 -249 -227 -415 -413 -471 -456 -413 -486 -510 -498 -616 -692 -705 -694 -674 -713 -969',
  },
}

/** A line the engine gives, on the game's tree: the moves' ids. */
export interface HelpLine {
  ids: string[]
  score: Score
}

export interface HelpGame {
  tree: GameTree
  /** The move asked about. */
  asked: string
  /** Every position's score, the lines' too (a line is worth the same all along). */
  scores: Record<string, Score>
  next: HelpLine
  better?: HelpLine
}

function readScore(text: string, ply: number): Score {
  if (text === '#') return checkmatedScore(ply % 2 ? 'black' : 'white')
  return text[0] === 'M' ? { type: 'mate', value: Number(text.slice(1)) } : { type: 'cp', value: Number(text) }
}

/** A move's whole game, where in it the move is, and what the engine says about it. */
export function helpGame({ id, next, better }: HelpMove): HelpGame {
  const [game, ply] = id.split('-')
  const { moves, evals } = GAMES[game]
  let at = { tree: createTree(), nodeId: ROOT_ID }
  for (const san of moves.split(' ')) at = addMove(at.tree, at.nodeId, san) ?? at
  let { tree } = at
  const line = mainline(tree)
  const marks = evals.split(' ')
  const scores: Record<string, Score> = Object.fromEntries(line.map((n, i) => [n.id, readScore(marks[i], i)]))
  const put = (from: string, ucis: string): HelpLine => {
    const end = addLine(tree, from, ucis.split(' '))
    tree = end.tree
    const ids = pathTo(tree, end.nodeId).map((n) => n.id)
    const own = ids.slice(ids.indexOf(from) + 1)
    for (const n of own) scores[n] ??= scores[from]
    return { ids: own, score: scores[from] }
  }
  const asked = line[Number(ply)].id
  const after = put(asked, next)
  const instead = better ? put(line[Number(ply) - 1].id, better) : undefined
  return { tree, asked, scores, next: after, better: instead }
}
