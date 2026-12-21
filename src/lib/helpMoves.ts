import type { MoveClass } from './classify'

// The moves Help us get better asks about, from real games: ones the coach has little to say on (coach), and ones whose
// verdict could be argued with (verdict). `id` is the game's last four digits and the move's number in it, counting both
// sides; the answers name it (schema.sql, help_answers), so an id is never used again for another move.

export interface HelpMove {
  id: string
  /** The position after the move. */
  fen: string
  uci: string
  san: string
}
export interface CoachMove extends HelpMove {
  /** What the coach said about it when the list was made. */
  says: string
}
export interface VerdictMove extends HelpMove {
  verdict: MoveClass
}

export const COACH_MOVES: CoachMove[] = [
  { id: '3644-26', fen: '2rqr1k1/1ppb1pp1/1bnp1n1p/p7/3PP3/P4N1P/1PB2PP1/RNBQR1K1 w - - 1 14', uci: 'a8c8', san: 'Rc8', says: 'A quiet move. That’s fine too.' },
  { id: '0336-21', fen: 'r1bqk1nr/1pp2pp1/pbnp3p/8/2BPP3/2N2N1P/P4PP1/R1BQR1K1 b kq - 1 11', uci: 'f1e1', san: 'Re1', says: 'Not exciting, but it works.' },
  { id: '0336-31', fen: 'r1b2r2/1pp1qppk/pbnp2np/7N/2BPP3/B4N1P/P4PP1/1R1QR1K1 b - - 11 16', uci: 'c1a3', san: 'Ba3', says: 'Quiet, but nothing beats it.' },
  { id: '8142-33', fen: 'r1brq1k1/1p2bppp/p3pn2/4B3/N7/1P1B4/P3QPPP/2RR2K1 b - - 6 17', uci: 'c3a4', san: 'Na4', says: 'Not exciting, but it works.' },
  { id: '4612-22', fen: '2kr3r/pp1q1p1p/2nbbnp1/2p1p3/3pP2N/PP1P2N1/2P1BPPP/R1BQ1RK1 w - - 0 12', uci: 'g7g6', san: 'g6', says: 'Nothing flashy. Just the best move.' },
  { id: '3644-34', fen: '2rqr2k/1ppbnp1n/1b1p2pB/p2N4/3PP3/P2Q1N1P/1PB2PP1/R3R1K1 w - - 3 18', uci: 'c6e7', san: 'Ne7', says: 'Not exciting, but it works.' },
  { id: '8278-40', fen: 'r6k/ppp3p1/1bnp2q1/3QpNPp/4P2P/P4r2/1PP5/2KR1B1R w - - 0 21', uci: 'h6h5', san: 'h5', says: 'Nothing flashy. Just the best move.' },
  { id: '3644-72', fen: '2r1r2k/5p2/6p1/4P1n1/1p1N4/2n1RPBP/6PK/2R5 w - - 2 37', uci: 'h7g5', san: 'Ng5', says: 'Nothing fancy, nothing wrong.' },
  { id: '8142-15', fen: 'rnbqk1nr/1p2bppp/p2pp3/8/2B1P3/2N2N2/PP2QPPP/R1B2RK1 b kq - 3 8', uci: 'd1e2', san: 'Qe2', says: 'Not exciting, but it works.' },
  { id: '1476-46', fen: '2k5/pp6/3p2r1/5p1p/3P3P/1P3bP1/P1P2P2/1R3RK1 w - - 0 24', uci: 'f7f5', san: 'f5', says: 'Nothing flashy. Just the best move.' },
  { id: '9938-49', fen: '1r2r1k1/3qbppp/3p4/3P1bP1/p1p2P1P/P1N5/1P1Q2B1/2KR3R b - - 2 25', uci: 'e3d2', san: 'Qd2', says: 'Quiet, but nothing beats it.' },
  { id: '4612-24', fen: '2kr3r/pp1q1p2/2nbbnp1/2p1p2p/3pP3/PP1P1NN1/2P1BPPP/R1BQ1RK1 w - - 0 13', uci: 'h7h5', san: 'h5', says: 'Nothing fancy, nothing wrong.' },
  { id: '2174-42', fen: 'r4kr1/p1p2p1p/2pb1B2/6P1/7P/1P3R2/P1PP4/RNK5 w - - 1 22', uci: 'e8f8', san: 'Kf8', says: 'Nothing fancy, nothing wrong.' },
  { id: '9764-49', fen: '3r2k1/ppp2ppp/2q5/8/3B4/2PQ4/n4PPP/5RK1 b - - 0 25', uci: 'c2c3', san: 'c3', says: 'Quiet, but nothing beats it.' },
]

export const VERDICT_MOVES: VerdictMove[] = [
  { id: '0336-45', fen: '1r3r2/1p1q2pk/pR1pp2p/4R2N/2B5/B6P/P4PP1/3Q2K1 b - - 0 23', uci: 'e1e5', san: 'Rxe5', verdict: 'brilliant' },
  { id: '3644-80', fen: '2r4k/5p2/4r1p1/4P3/1p6/1R3PBP/1n4PK/8 w - - 0 41', uci: 'd1b2', san: 'Nxb2', verdict: 'great' },
  { id: '2974-36', fen: '1r4k1/p1p2ppp/2Q2q2/3n4/2P3b1/P7/5PPP/2BR2K1 w - - 1 19', uci: 'e6g4', san: 'Bg4', verdict: 'brilliant' },
  { id: '8142-71', fen: '3Q4/1b3qkp/p5p1/3npp2/Pp3b2/1P4N1/2r2PPP/B2R1BK1 b - - 9 36', uci: 'b2a1', san: 'Ba1', verdict: 'great' },
  { id: '9764-55', fen: '3r2k1/ppp2p1p/6p1/8/2qBQ3/2P5/n4PPP/4R1K1 b - - 1 28', uci: 'c2e4', san: 'Qe4', verdict: 'miss' },
  { id: '3042-38', fen: 'r1br2k1/pp3ppp/2nP4/8/5P2/1PN1P1P1/3K3P/R4B1R w - - 1 20', uci: 'f8d8', san: 'Rd8', verdict: 'great' },
  { id: '8036-21', fen: 'r1bqk2r/ppp2Bpp/2np4/8/3P4/B1b2N2/P4PPP/R2Q1RK1 b kq - 0 11', uci: 'c4f7', san: 'Bxf7+', verdict: 'blunder' },
  { id: '0042-19', fen: 'r1bqk2r/1p2bppp/p1nppn2/4P3/2B5/2N2N2/PP2QPPP/R1BR2K1 b kq - 0 10', uci: 'e4e5', san: 'e5', verdict: 'great' },
  { id: '3644-28', fen: '2rqr2k/1ppb1pp1/1bnp1n1p/p7/3PP3/P1N2N1P/1PB2PP1/R1BQR1K1 w - - 3 15', uci: 'g8h8', san: 'Kh8', verdict: 'inaccuracy' },
  { id: '9938-39', fen: 'r1bq1rk1/4bppp/3p4/3P2P1/p1p2P2/Pp2Q2P/1PP1N1B1/2KR3R b - - 0 20', uci: 'a2a3', san: 'a3', verdict: 'great' },
  { id: '0694-16', fen: 'r1b1k1nr/pp3ppp/2nb4/1q6/3P1p2/5N2/PPP3PP/RNBQ1RK1 w kq - 0 9', uci: 'b6b5', san: 'Qxb5', verdict: 'great' },
  { id: '8142-63', fen: '2r3k1/Qb3q1p/p5p1/3npp2/Pp3b2/1P4N1/1B3PPP/3R1BK1 b - - 1 32', uci: 'd4a7', san: 'Qa7', verdict: 'great' },
  { id: '3042-46', fen: 'r5k1/pp3ppp/3r4/8/1n2BP2/1P2P1P1/4K2P/R6R w - - 2 24', uci: 'c6b4', san: 'Nb4', verdict: 'mistake' },
  { id: '1476-30', fen: '2kr3r/ppp2ppp/3b1nN1/3p4/8/1P2P1P1/PBP2P1P/1R1b1RK1 w - - 0 16', uci: 'e2d1', san: 'Bxd1', verdict: 'great' },
]
