// Famous games, each the daily puzzle of its own day, in the place of the list's (lib/puzzleData.ts, dailyLine). Every
// move to find was checked with Stockfish: nothing else wins, mates in as many moves, or holds. Never a move's name in the
// words: they say the piece.

import { playerColor, puzzleGoal, solvedLine, type Puzzle } from './puzzles'

export interface Story {
  /** As in public/puzzle-data: the position before the other side's last move, the moves, no rating, the themes. */
  line: string
  /** Before you solve it, and after: a paragraph each. */
  before: string[]
  after: string[]
  /** The game: who played it, and where and when. */
  from: string
  /** The whole game and how it ended; a study has none. */
  game?: string
}

/** The game as Game review opens it: who played, where and when. */
export function storyPgn({ from, game }: Pick<Story, 'from' | 'game'>): string | null {
  if (!game) return null
  const [players, place = ''] = from.split(' • ')
  const [white, black] = players.split(' vs ')
  const year = /\d{4}/.exec(place)?.[0]
  const site = place.includes(',') ? place.split(',')[0] : ''
  const tags = { White: white, Black: black, Result: game.split(' ').at(-1), ...(site && { Site: site }), ...(year && { Date: `${year}.??.??` }) }
  return `${Object.entries(tags)
    .map(([k, v]) => `[${k} "${v}"]`)
    .join('\n')}\n\n${game}`
}

/** By the puzzle's day (lib/puzzles.ts, dayNumber). */
export const STORIES: Record<number, Story> = {
  364: {
    line: 'reti1910 rnb1kb1r/pp3ppp/2p2n2/4q3/4N3/3Q4/PPPB1PPP/2KR1BNR_b_kq_-_1_8 f6e4,d3d8,e8d8,d2g5,d8c7,g5d8 0 mateIn3',
    before: ['Vienna, 1910. Two young masters sit down for a quick friendly game.', 'Black has just taken a knight, and he thinks he’s doing fine. He has three moves left to live.'],
    after: [
      'The queen gives herself up to drag the king out. Then the bishop and the rook check him together, and he has to run.',
      'Tartakower stepped forward, and the bishop mated him. Going back home was no better: there the rook does it.',
    ],
    from: 'Richard Réti vs Savielly Tartakower • Vienna, 1910',
    game: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Qd3 e5 dxe5 Qa5+ Bd2 Qxe5 O-O-O Nxe4 Qd8+ Kxd8 Bg5+ Kc7 Bd8# 1-0',
  },
  365: {
    line: 'morphy1858 4kb1r/p2B1ppp/4qn2/4p1B1/4P3/1Q6/PPP2PPP/2KR4_b_k_-_0_15 f6d7,b3b8,d7b8,d1d8 0 mateIn2',
    before: ['Paris, 1858. Paul Morphy is at the opera, but a duke and a count want a game, right there in their box.', 'He is 21, he’d rather watch the show, and he’s been giving pieces away to finish quickly.'],
    after: ['The queen goes too. Once the knight has taken her, nobody is watching the middle of the back row, and the last rook walks in.', 'Two pieces were left in Morphy’s attack, and both of them were needed.'],
    from: 'Paul Morphy vs Duke of Brunswick and Count Isouard • Paris, 1858',
    game: 'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8# 1-0',
  },
  366: {
    line: 'greco1620 rn1qkbnr/p1ppp2p/1p4P1/7Q/3P4/3B4/PPP2PbP/RNB1K1NR_b_KQkq_-_0_6 g8f6,g6h7,f6h5,d3g6 0 mateIn2',
    before: ['This one is 400 years old. Gioachino Greco travelled Europe playing chess for money, and wrote down his best tricks.', 'Black is winning a rook in the corner, and now his knight attacks the queen too. What’s the hurry?'],
    after: ['Let him have the queen. The pawn clears the way with check, and while the knight is busy taking her, the bishop slides in behind it.', 'Black’s own pieces fill the squares around their king, so one bishop is enough.'],
    from: 'Gioachino Greco vs an unknown player • around 1620',
    game: 'e4 b6 d4 Bb7 Bd3 f5 exf5 Bxg2 Qh5+ g6 fxg6 Nf6 gxh7+ Nxh5 Bg6# 1-0',
  },
  367: {
    line: 'byrne1956 r3r1k1/pp3pbp/1qp3p1/2B5/2BP2b1/Q1n2N2/P4PPP/3RK2R_w_K_-_2_17 e1f1,g4e6,c5b6,e6c4,f1g1,c3e2 0 crushing',
    before: ['New York, 1956. Black is Bobby Fischer, and he is 13 years old.', 'His queen is under attack, so everyone expects her to move. He leaves her there.'],
    after: [
      'He let the queen go for a bishop. Then his bishop and knight took turns checking the king, picking things up along the way.',
      'Fischer mated him on move 41. It’s been called the Game of the Century ever since.',
    ],
    from: 'Donald Byrne vs Bobby Fischer • New York, 1956',
    game: 'Nf3 Nf6 c4 g6 Nc3 Bg7 d4 O-O Bf4 d5 Qb3 dxc4 Qxc4 c6 e4 Nbd7 Rd1 Nb6 Qc5 Bg4 Bg5 Na4 Qa3 Nxc3 bxc3 Nxe4 Bxe7 Qb6 Bc4 Nxc3 Bc5 Rfe8+ Kf1 Be6 Bxb6 Bxc4+ Kg1 Ne2+ Kf1 Nxd4+ Kg1 Ne2+ Kf1 Nc3+ Kg1 axb6 Qb4 Ra4 Qxb6 Nxd1 h3 Rxa2 Kh2 Nxf2 Re1 Rxe1 Qd8+ Bf8 Nxe1 Bd5 Nf3 Ne4 Qb8 b5 h4 h5 Ne5 Kg7 Kg1 Bc5+ Kf1 Ng3+ Ke1 Bb4+ Kd1 Bb3+ Kc1 Ne2+ Kb1 Nc3+ Kc1 Rc2# 0-1',
  },
  368: {
    line: 'immortal1851 rnb1k1nr/p2p1ppp/3B4/1p1NPN1P/6P1/3P1Q2/P1P1K3/q5b1_b_kq_-_1_20 b8a6,f5g7,e8d8,f3f6,g8f6,d6e7 0 mateIn3',
    before: ['London, 1851. The best players in the world are in town, and between rounds two of them play for fun.', 'White has given away a bishop and both his rooks. He isn’t finished giving.'],
    after: ['The queen went last. That left Black with almost his whole army, and White with a bishop and two knights in exactly the right places.', 'They call it the Immortal Game.'],
    from: 'Adolf Anderssen vs Lionel Kieseritzky • London, 1851',
    game: 'e4 e5 f4 exf4 Bc4 Qh4+ Kf1 b5 Bxb5 Nf6 Nf3 Qh6 d3 Nh5 Nh4 Qg5 Nf5 c6 g4 Nf6 Rg1 cxb5 h4 Qg6 h5 Qg5 Qf3 Ng8 Bxf4 Qf6 Nc3 Bc5 Nd5 Qxb2 Bd6 Bxg1 e5 Qxa1+ Ke2 Na6 Nxg7+ Kd8 Qf6+ Nxf6 Be7# 1-0',
  },
  369: {
    line: 'boden1853 2k1rb1r/ppp3pp/2n2q2/3p1b2/2B2P2/2P1BQ2/PP1N1P1P/2KR3R_w_-_-_0_14 c4d5,f6c3,b2c3,f8a3 0 mateIn2',
    before: ['London, 1853. White has castled on the long side and just helped himself to a pawn in the middle.', 'His king looks tucked away. Look at which lines Black’s two bishops could use.'],
    after: ['The queen opens the door, and the two bishops cross in front of the king like scissors.', 'It’s been known as Boden’s mate ever since.'],
    from: 'R. Schulder vs Samuel Boden • London, 1853',
    game: 'e4 e5 Nf3 d6 c3 f5 Bc4 Nf6 d4 fxe4 dxe5 exf3 exf6 Qxf6 gxf3 Nc6 f4 Bd7 Be3 O-O-O Nd2 Re8 Qf3 Bf5 O-O-O d5 Bxd5 Qxc3+ bxc3 Ba3# 0-1',
  },
  370: {
    line: 'saavedra1895 8/2P5/8/8/3r4/1K6/8/k7_b_-_-_0_1 d4d3,b3c2,d3d4,c7c8r,d4a4,c2b3 0 promotion,crushing',
    before: ['A Glasgow newspaper printed this in 1895 and said it was a draw. Then a priest named Fernando Saavedra wrote in.', 'He wasn’t a famous player. He’d just found the move everybody else had missed.'],
    after: [
      'A new queen would let Black force stalemate: he gives up his rook with check, and there’s nothing left to move. So the pawn becomes a rook.',
      'Now White threatens mate, and when Black’s rook stops it, the king attacks that rook and threatens mate again.',
    ],
    from: 'Fernando Saavedra’s discovery • Glasgow, 1895',
  },
  371: {
    line: 'carlsen2016 2R3k1/4bpp1/1p1p4/5R1P/4PQ2/5P2/r4q1P/7K_b_-_-_4_49 g8h7,f4h6,h7h6,c8h8 0 mateIn2',
    before: ['New York, 2016. The last game of the World Championship, and Magnus Carlsen’s birthday.', 'Black is one move from mating him. It’s White’s turn.'],
    after: ['The queen steps right in front of the king. If the king takes her, one rook mates him; if the pawn does, the other one does.', 'Karjakin saw it and resigned. Carlsen kept his title.'],
    from: 'Magnus Carlsen vs Sergey Karjakin • New York, 2016',
    game: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 f3 e5 Nb3 Be7 c4 a5 Be3 a4 Nc1 O-O Nc3 Qa5 Qd2 Na6 Be2 Nc5 O-O Bd7 Rb1 Rfc8 b4 axb3 axb3 Qd8 Nd3 Ne6 Nb4 Bc6 Rfd1 h5 Bf1 h4 Qf2 Nd7 g3 Ra3 Bh3 Rca8 Nc2 R3a6 Nb4 Ra5 Nc2 b6 Rd2 Qc7 Rbd1 Bf8 gxh4 Nf4 Bxf4 exf4 Bxd7 Qxd7 Nb4 Ra3 Nxc6 Qxc6 Nb5 Rxb3 Nd4 Qxc4 Nxb3 Qxb3 Qe2 Be7 Kg2 Qe6 h5 Ra3 Rd3 Ra2 R3d2 Ra3 Rd3 Ra7 Rd5 Rc7 Qd2 Qf6 Rf5 Qh4 Rc1 Ra7 Qxf4 Ra2+ Kh1 Qf2 Rc8+ Kh7 Qh6+ 1-0',
  },
  372: {
    line: 'lasker1889 r4rk1/1b2bppp/ppq1pn2/2ppB2N/5P2/1P1BP3/P1PPQ1PP/R4RK1_b_-_-_1_14 f6h5,d3h7,g8h7,e2h5,h7g8,e5g7,g8g7,h5g4 0 crushing',
    before: ['Amsterdam, 1889. White is Emanuel Lasker, 20 years old and not yet famous.', 'Black has just taken his knight. Lasker doesn’t take back. Both his bishops are pointing at the king.'],
    after: [
      'One bishop, then the other. With two pawns gone from in front of the king, the queen chases him to the edge and a rook is about to join her.',
      'People have copied the idea for more than a century. Five years later Lasker was World Champion.',
    ],
    from: 'Emanuel Lasker vs Johann Bauer • Amsterdam, 1889',
    game: 'f4 d5 e3 Nf6 b3 e6 Bb2 Be7 Bd3 b6 Nf3 Bb7 Nc3 Nbd7 O-O O-O Ne2 c5 Ng3 Qc7 Ne5 Nxe5 Bxe5 Qc6 Qe2 a6 Nh5 Nxh5 Bxh7+ Kxh7 Qxh5+ Kg8 Bxg7 Kxg7 Qg4+ Kh7 Rf3 e5 Rh3+ Qh6 Rxh6+ Kxh6 Qd7 Bf6 Qxb7 Kg7 Rf1 Rab8 Qd7 Rfd8 Qg4+ Kf8 fxe5 Bg7 e6 Rb7 Qg6 f6 Rxf6+ Bxf6 Qxf6+ Ke8 Qh8+ Ke7 Qg7+ Kxe6 Qxb7 Rd6 Qxa6 d4 exd4 cxd4 h4 d3 Qxd3 1-0',
  },
  373: {
    line: 'legall1750 rn1qkbnr/ppp2p1p/3p2p1/4N3/2B1P1b1/2N5/PPPP1PPP/R1BQK2R_b_KQkq_-_0_5 g4d1,c4f7,e8e7,c3d5 0 mateIn2',
    before: ['Paris, around 1750. The Sire de Légall is the strongest player in the city’s most famous chess café.', 'His opponent spots a free queen and takes her. She wasn’t free.'],
    after: ['A bishop and two knights, and the king is mated in the middle of the board on move seven.', 'It still works today. When a queen looks free, look twice.'],
    from: 'Légall vs Saint Brie • Paris, around 1750',
    game: 'e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5 Bxd1 Bxf7+ Ke7 Nd5# 1-0',
  },
  374: {
    line: 'evergreen1852 1r2k1r1/pbppRp1p/1bn2P2/8/Q7/B1PB1q2/P4PPP/3R2K1_b_-_-_0_20 c6e7,a4d7,e8d7,d3f5,d7e8,f5d7,e8f8,a3e7 0 mateIn4',
    before: ['Berlin, 1852. Black is about to mate, so White can’t stop for breath.', 'Every move has to be a check, and the first one is the hardest to believe.'],
    after: ['Queen first, to pull the king into the open. Then two pieces check him at once, and he never gets a free move.', 'They call it the Evergreen Game. The winner played the Immortal Game a year earlier.'],
    from: 'Adolf Anderssen vs Jean Dufresne • Berlin, 1852',
    game: 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 d4 exd4 O-O d3 Qb3 Qf6 e5 Qg6 Re1 Nge7 Ba3 b5 Qxb5 Rb8 Qa4 Bb6 Nbd2 Bb7 Ne4 Qf5 Bxd3 Qh5 Nf6+ gxf6 exf6 Rg8 Rad1 Qxf3 Rxe7+ Nxe7 Qxd7+ Kxd7 Bf5+ Ke8 Bd7+ Kf8 Bxe7# 1-0',
  },
  375: {
    line: 'torre1920 2r1r1k1/1p1qbppp/3p1B2/p2P4/3Q4/5N2/PP2RPPP/4R1K1_b_-_-_0_17 e7f6,d4g4,d7b5,g4c4 0 crushing,deflection',
    before: ['New Orleans, 1920. Black’s queen has one job: she helps guard the back row, so she must never leave it.', 'White starts tempting her.'],
    after: [
      'Nobody can take the white queen. The black queen and the rook beside her both have to watch the back row.',
      'In the game White kept offering her, move after move, until Black ran out of safe squares. Some say it’s too good to be true, and that the two friends made it up.',
    ],
    from: 'Edwin Adams vs Carlos Torre • New Orleans, 1920',
    game: 'e4 e5 Nf3 d6 d4 exd4 Qxd4 Nc6 Bb5 Bd7 Bxc6 Bxc6 Nc3 Nf6 O-O Be7 Nd5 Bxd5 exd5 O-O Bg5 c6 c4 cxd5 cxd5 Re8 Rfe1 a5 Re2 Rc8 Rae1 Qd7 Bxf6 Bxf6 Qg4 Qb5 Qc4 Qd7 Qc7 Qb5 a4 Qxa4 Re4 Qb5 Qxb7 1-0',
  },
  376: {
    line: 'reti1921 7K/8/k1P4p/8/8/8/8/8_b_-_-_0_1 h6h5,h8g7,h5h4,g7f6,a6b6,f6e5,h4h3,e5d6 0 equality,pawnEndgame',
    before: ['Richard Réti made this one up in 1921. White’s king is two steps too slow to catch the pawn, and too far away to help his own.', 'He saves the game anyway.'],
    after: ['The king walks between the two. Each step gets him closer to both pawns at once, and Black can’t stop both plans.', 'On a chessboard the diagonal road is no longer than the straight one.'],
    from: 'A study by Richard Réti • 1921',
  },
  377: {
    line: 'steinitz1895 r1r5/pp1qnk1p/5pp1/3p2N1/6Q1/8/PP3PPP/2R1R1K1_b_-_-_1_21 f7e8,e1e7,e8f8,e7f7,f8g8,f7g7,g8h8,g7h7 0 crushing',
    before: ['Hastings, 1895. White is Wilhelm Steinitz, 59 years old. He lost his World Championship title the year before.', 'All of White’s heavy pieces are aimed at something. One of them goes first.'],
    after: [
      'The rook walks up to the king and dares him to take it, again and again. Taking it loses every time.',
      'Von Bardeleben saw what was coming. The story goes that he got up, walked out and let his clock run down.',
    ],
    from: 'Wilhelm Steinitz vs Curt von Bardeleben • Hastings, 1895',
    game: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Nc3 d5 exd5 Nxd5 O-O Be6 Bg5 Be7 Bxd5 Bxd5 Nxd5 Qxd5 Bxe7 Nxe7 Re1 f6 Qe2 Qd7 Rac1 c6 d5 cxd5 Nd4 Kf7 Ne6 Rhc8 Qg4 g6 Ng5+ Ke8 Rxe7+ Kf8 Rf7+ Kg8 Rg7+ Kh8 Rxh7+ 1-0',
  },
}

/** What to do, for its header: "White to mate in 3." */
export function dailyTask(p: Puzzle): string {
  const side = playerColor(p) === 'white' ? 'White' : 'Black'
  const mate = p.themes.map((t) => /^mateIn([1-9])$/.exec(t)?.[1]).find(Boolean)
  return `${side} to ${mate ? `mate in ${mate}` : p.themes.includes('equality') ? 'play and draw' : 'play and win'}.`
}

/** The day's own, or a few words from the puzzle itself. `tell`: the coach may say what there is to win (Coach hint). */
export function dailyStory(day: number, p: Puzzle, tell: boolean): Omit<Story, 'line'> {
  const story = STORIES[day]
  // (Its day had another puzzle, still open somewhere.)
  if (story?.line.startsWith(`${p.id} `)) return story
  const idea = solvedLine(p).replace(/^Nicely found\.\s*/, '')
  return { before: [puzzleGoal(p, tell)], after: idea ? [idea] : [], from: 'From a game on Lichess' }
}
