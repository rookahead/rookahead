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
  },
  365: {
    line: 'morphy1858 4kb1r/p2B1ppp/4qn2/4p1B1/4P3/1Q6/PPP2PPP/2KR4_b_k_-_0_15 f6d7,b3b8,d7b8,d1d8 0 mateIn2',
    before: ['Paris, 1858. Paul Morphy is at the opera, but a duke and a count want a game, right there in their box.', 'He is 21, he’d rather watch the show, and he’s been giving pieces away to finish quickly.'],
    after: ['The queen goes too. Once the knight has taken her, nobody is watching the middle of the back row, and the last rook walks in.', 'Two pieces were left in Morphy’s attack, and both of them were needed.'],
    from: 'Paul Morphy vs Duke of Brunswick and Count Isouard • Paris, 1858',
  },
  366: {
    line: 'greco1620 rn1qkbnr/p1ppp2p/1p4P1/7Q/3P4/3B4/PPP2PbP/RNB1K1NR_b_KQkq_-_0_6 g8f6,g6h7,f6h5,d3g6 0 mateIn2',
    before: ['This one is 400 years old. Gioachino Greco travelled Europe playing chess for money, and wrote down his best tricks.', 'Black is winning a rook in the corner, and now his knight attacks the queen too. What’s the hurry?'],
    after: ['Let him have the queen. The pawn clears the way with check, and while the knight is busy taking her, the bishop slides in behind it.', 'Black’s own pieces fill the squares around their king, so one bishop is enough.'],
    from: 'Gioachino Greco vs an unknown player • around 1620',
  },
  367: {
    line: 'byrne1956 r3r1k1/pp3pbp/1qp3p1/2B5/2BP2b1/Q1n2N2/P4PPP/3RK2R_w_K_-_2_17 e1f1,g4e6,c5b6,e6c4,f1g1,c3e2 0 crushing',
    before: ['New York, 1956. Black is Bobby Fischer, and he is 13 years old.', 'His queen is under attack, so everyone expects her to move. He leaves her there.'],
    after: [
      'He let the queen go for a bishop. Then his bishop and knight took turns checking the king, picking things up along the way.',
      'Fischer mated him on move 41. It’s been called the Game of the Century ever since.',
    ],
    from: 'Donald Byrne vs Bobby Fischer • New York, 1956',
  },
  368: {
    line: 'immortal1851 rnb1k1nr/p2p1ppp/3B4/1p1NPN1P/6P1/3P1Q2/P1P1K3/q5b1_b_kq_-_1_20 b8a6,f5g7,e8d8,f3f6,g8f6,d6e7 0 mateIn3',
    before: ['London, 1851. The best players in the world are in town, and between rounds two of them play for fun.', 'White has given away a bishop and both his rooks. He isn’t finished giving.'],
    after: ['The queen went last. That left Black with almost his whole army, and White with a bishop and two knights in exactly the right places.', 'They call it the Immortal Game.'],
    from: 'Adolf Anderssen vs Lionel Kieseritzky • London, 1851',
  },
  369: {
    line: 'boden1853 2k1rb1r/ppp3pp/2n2q2/3p1b2/2B2P2/2P1BQ2/PP1N1P1P/2KR3R_w_-_-_0_14 c4d5,f6c3,b2c3,f8a3 0 mateIn2',
    before: ['London, 1853. White has castled on the long side and just helped himself to a pawn in the middle.', 'His king looks tucked away. Look at which lines Black’s two bishops could use.'],
    after: ['The queen opens the door, and the two bishops cross in front of the king like scissors.', 'It’s been known as Boden’s mate ever since.'],
    from: 'R. Schulder vs Samuel Boden • London, 1853',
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
  },
  372: {
    line: 'lasker1889 r4rk1/1b2bppp/ppq1pn2/2ppB2N/5P2/1P1BP3/P1PPQ1PP/R4RK1_b_-_-_1_14 f6h5,d3h7,g8h7,e2h5,h7g8,e5g7,g8g7,h5g4 0 crushing',
    before: ['Amsterdam, 1889. White is Emanuel Lasker, 20 years old and not yet famous.', 'Black has just taken his knight. Lasker doesn’t take back. Both his bishops are pointing at the king.'],
    after: [
      'One bishop, then the other. With two pawns gone from in front of the king, the queen chases him to the edge and a rook is about to join her.',
      'People have copied the idea for more than a century. Five years later Lasker was World Champion.',
    ],
    from: 'Emanuel Lasker vs Johann Bauer • Amsterdam, 1889',
  },
  373: {
    line: 'legall1750 rn1qkbnr/ppp2p1p/3p2p1/4N3/2B1P1b1/2N5/PPPP1PPP/R1BQK2R_b_KQkq_-_0_5 g4d1,c4f7,e8e7,c3d5 0 mateIn2',
    before: ['Paris, around 1750. The Sire de Légall is the strongest player in the city’s most famous chess café.', 'His opponent spots a free queen and takes her. She wasn’t free.'],
    after: ['A bishop and two knights, and the king is mated in the middle of the board on move seven.', 'It still works today. When a queen looks free, look twice.'],
    from: 'Légall vs Saint Brie • Paris, around 1750',
  },
  374: {
    line: 'evergreen1852 1r2k1r1/pbppRp1p/1bn2P2/8/Q7/B1PB1q2/P4PPP/3R2K1_b_-_-_0_20 c6e7,a4d7,e8d7,d3f5,d7e8,f5d7,e8f8,a3e7 0 mateIn4',
    before: ['Berlin, 1852. Black is about to mate, so White can’t stop for breath.', 'Every move has to be a check, and the first one is the hardest to believe.'],
    after: ['Queen first, to pull the king into the open. Then two pieces check him at once, and he never gets a free move.', 'They call it the Evergreen Game. The winner played the Immortal Game a year earlier.'],
    from: 'Adolf Anderssen vs Jean Dufresne • Berlin, 1852',
  },
  375: {
    line: 'torre1920 2r1r1k1/1p1qbppp/3p1B2/p2P4/3Q4/5N2/PP2RPPP/4R1K1_b_-_-_0_17 e7f6,d4g4,d7b5,g4c4 0 crushing,deflection',
    before: ['New Orleans, 1920. Black’s queen has one job: she helps guard the back row, so she must never leave it.', 'White starts tempting her.'],
    after: [
      'Nobody can take the white queen. The black queen and the rook beside her both have to watch the back row.',
      'In the game White kept offering her, move after move, until Black ran out of safe squares. Some say it’s too good to be true, and that the two friends made it up.',
    ],
    from: 'Edwin Adams vs Carlos Torre • New Orleans, 1920',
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
