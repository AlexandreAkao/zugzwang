import { Chess, type Square } from 'chess.js';
import { describe, expect, it } from 'vitest';
import type { Score } from '../../../engine/types';
import { judgeMove } from '../classify';
import {
  CLASS_THRESHOLDS,
  classifyMove,
  classifyPly,
  classifyWithoutEngine,
  isSacrifice,
  legalMoveCount,
  staticExchange,
  type ClassifyContext,
  type ClassifyLine,
} from '../moveClass';
import type { Color, PositionEval } from '../types';

const cp = (value: number): Score => ({ type: 'cp', value });
const mate = (value: number): Score => ({ type: 'mate', value });

function fenAfter(fen: string, uci: string): string {
  const c = new Chess(fen);
  c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  return c.fen();
}

/** Build a classification context from White-POV scores before/after the move. */
function ctx(o: {
  fenBefore: string;
  uci: string;
  mover: Color;
  before: Score;
  after: Score;
  lines: ClassifyLine[];
  replyPv?: string[];
  inBook?: boolean;
  prevOpponentLoss?: number | null;
}): ClassifyContext {
  const fa = fenAfter(o.fenBefore, o.uci);
  const best = o.lines[0]?.pv[0] ?? null;
  const judgement = judgeMove({ score: o.before, fen: o.fenBefore }, { score: o.after, fen: fa }, o.mover, o.uci, best);
  return {
    judgement,
    mover: o.mover,
    fenBefore: o.fenBefore,
    fenAfter: fa,
    uci: o.uci,
    inBook: o.inBook ?? false,
    lines: o.lines,
    replyPv: o.replyPv ?? [],
    prevOpponentLoss: o.prevOpponentLoss ?? null,
  };
}

// Morphy vs Duke Karl / Count Isouard, Paris 1858 ("Opera Game"): 16.Qb8+!! Nxb8 17.Rd8#.
const OPERA = '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16';
// Légal's mate: 1.e4 e5 2.Nf3 d6 3.Bc4 Bg4 4.Nc3 g6? 5.Nxe5!! (the queen is left to Bxd1).
const LEGAL = 'rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5';
// 1.e4 e5 2.Nf3 Nc6 3.Bc4 Qh4?? — the queen hangs to Nxh4.
const QH4 = 'r1b1kbnr/pppp1ppp/2n5/4p3/2B1P2q/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';

describe('brilliant', () => {
  it('detects the Opera Game queen sacrifice 16.Qb8+!!', () => {
    const c = ctx({
      fenBefore: OPERA,
      uci: 'b3b8',
      mover: 'white',
      before: mate(2),
      after: mate(1),
      lines: [
        { score: mate(2), pv: ['b3b8', 'd7b8', 'd1d8'] },
        { score: cp(250), pv: ['g5f6', 'g7f6'] },
      ],
      replyPv: ['d7b8', 'd1d8'],
    });
    expect(classifyMove(c)).toBe('brilliant');
  });

  it('detects Légal’s 5.Nxe5!! leaving the queen en prise', () => {
    const c = ctx({
      fenBefore: LEGAL,
      uci: 'f3e5',
      mover: 'white',
      before: cp(220),
      after: cp(220),
      lines: [
        { score: cp(220), pv: ['f3e5', 'g4e6'] },
        { score: cp(60), pv: ['h2h3', 'g4f3'] },
      ],
      replyPv: ['g4e6', 'c3d5'],
    });
    expect(isSacrifice(c.fenBefore, c.fenAfter, c.uci, 'white', c.replyPv, c.lines[1])).toBe(true);
    expect(classifyMove(c)).toBe('brilliant');
  });

  it('is not brilliant when the mover is already completely winning (+10)', () => {
    const c = ctx({
      fenBefore: OPERA,
      uci: 'b3b8',
      mover: 'white',
      before: mate(2),
      after: mate(1),
      lines: [
        { score: mate(2), pv: ['b3b8', 'd7b8', 'd1d8'] },
        { score: cp(1000), pv: ['g5f6', 'g7f6'] },
      ],
      replyPv: ['d7b8', 'd1d8'],
    });
    expect(classifyMove(c)).toBe('best');
    // Without a second line the pre-move eval decides (+10 ≥ 95%).
    expect(classifyMove({ ...c, lines: [c.lines[0]] })).toBe('best');
  });

  it('is not brilliant for normal captures, recaptures and trades', () => {
    // 1.e4 d5 2.exd5 Qxd5: a recapture.
    const scandi = ctx({
      fenBefore: 'rnbqkbnr/ppp1pppp/8/3P4/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 2',
      uci: 'd8d5',
      mover: 'black',
      before: cp(30),
      after: cp(40),
      lines: [
        { score: cp(30), pv: ['d8d5', 'b1c3'] },
        { score: cp(50), pv: ['g8f6', 'c2c4'] },
      ],
      replyPv: ['b1c3', 'd5a5'],
    });
    expect(classifyMove(scandi)).toBe('best');
    // Exchange Ruy Lopez 4.Bxc6: the bishop is taken back, but it took a knight.
    const ruy = ctx({
      fenBefore: 'r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4',
      uci: 'b5c6',
      mover: 'white',
      before: cp(30),
      after: cp(25),
      lines: [
        { score: cp(30), pv: ['b5a4', 'g8f6'] },
        { score: cp(25), pv: ['b5c6', 'd7c6'] },
      ],
      replyPv: ['d7c6', 'e1g1', 'f7f6'],
    });
    expect(classifyMove(ruy)).toBe('excellent');
  });

  it('is not brilliant when the "sacrificed" piece cannot really be taken (simple tactic)', () => {
    // The bishop on b5 is attacked by the c6 pawn, but cxb5 drops the queen to Rxd8 — not a sacrifice.
    const fen = '3qk3/8/2p5/1B6/8/8/8/3RK3 w - - 0 1';
    const after = fenAfter(fen, 'd1d2');
    expect(isSacrifice(fen, after, 'd1d2', 'white', [], null)).toBe(false);
  });

  it('measures static exchanges with x-rays and pins', () => {
    const see = (fen: string) => staticExchange(new Chess(fen), 'e5' as Square);
    expect(see('4k3/8/3p4/4n3/5P2/8/8/4K3 w - - 0 1')).toBe(2); // fxe5 dxe5: 3 - 1
    expect(see('4k3/8/8/4n3/8/8/8/4R1K1 w - - 0 1')).toBe(3); // undefended
    expect(see('4r1k1/8/8/4n3/8/8/8/4R1K1 w - - 0 1')).toBe(0); // Rxe5 Rxe5 loses the exchange: don't
    expect(see('4r1k1/8/8/4n3/8/8/4R3/4R1K1 w - - 0 1')).toBe(3); // doubled rooks: the x-ray wins it
    expect(see('4k3/b7/8/4n3/3P4/8/8/6K1 w - - 0 1')).toBe(0); // the d4 pawn is pinned
  });
});

describe('great', () => {
  const base = {
    fenBefore: QH4,
    uci: 'f3h4',
    mover: 'white' as const,
    before: cp(900),
    after: cp(880),
    replyPv: ['g7g5', 'h4f5'],
  };

  it('is the only good move when the second line is much worse', () => {
    const c = ctx({ ...base, lines: [{ score: cp(900), pv: ['f3h4', 'g7g5'] }, { score: cp(40), pv: ['d2d3', 'h4h5'] }] });
    expect(classifyMove(c)).toBe('great');
  });

  it('needs a second line (MultiPV 1 → just best)', () => {
    const c = ctx({ ...base, lines: [{ score: cp(900), pv: ['f3h4', 'g7g5'] }] });
    expect(classifyMove(c)).toBe('best');
  });

  it('is just best when the alternatives are only slightly worse or still winning', () => {
    const close = ctx({ ...base, lines: [{ score: cp(900), pv: ['f3h4'] }, { score: cp(700), pv: ['d2d3'] }] });
    expect(classifyMove(close)).toBe('best');
    const gap = CLASS_THRESHOLDS.greatGap;
    expect(gap).toBeGreaterThanOrEqual(10);
  });
});

describe('miss', () => {
  const missCtx = (after: number, prevOpponentLoss: number | null) =>
    ctx({
      fenBefore: QH4,
      uci: 'd2d3',
      mover: 'white',
      before: cp(900),
      after: cp(after),
      lines: [{ score: cp(900), pv: ['f3h4'] }, { score: cp(40), pv: ['d2d3'] }],
      replyPv: ['h4h5'],
      prevOpponentLoss,
    });

  it('flags failing to punish an opponent blunder', () => {
    expect(classifyMove(missCtx(50, 42))).toBe('miss');
  });

  it('stays a blunder without an opponent error, or when the mover ends up lost', () => {
    expect(classifyMove(missCtx(50, 0))).toBe('blunder');
    expect(classifyMove(missCtx(50, null))).toBe('blunder');
    expect(classifyMove(missCtx(-250, 42))).toBe('blunder');
  });

  it('flags a lost forced mate that leaves the game roughly level', () => {
    const c = ctx({
      fenBefore: QH4,
      uci: 'd2d3',
      mover: 'white',
      before: mate(3),
      after: cp(60),
      lines: [{ score: mate(3), pv: ['f3h4'] }],
      prevOpponentLoss: null,
    });
    expect(c.judgement.missedMate).toBe(3);
    expect(classifyMove(c)).toBe('miss');
  });
});

describe('forced and book', () => {
  it('labels the only legal move as forced', () => {
    const fen = '4R2k/6pp/8/8/8/8/K7/5r2 b - - 0 1';
    expect(legalMoveCount(fen)).toBe(1);
    const c = ctx({ fenBefore: fen, uci: 'f1f8', mover: 'black', before: cp(900), after: cp(900), lines: [{ score: cp(900), pv: ['f1f8'] }] });
    expect(classifyMove(c)).toBe('forced');
    expect(classifyWithoutEngine(fen, false)).toBe('forced');
  });

  it('accepts book moves up to an inaccuracy, not mistakes or blunders', () => {
    const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    const ok = ctx({ fenBefore: start, uci: 'f2f4', mover: 'white', before: cp(30), after: cp(-60), lines: [{ score: cp(30), pv: ['e2e4'] }], inBook: true });
    expect(ok.judgement.classification).toBe('inaccuracy');
    expect(classifyMove(ok)).toBe('book');
    const bad = ctx({ fenBefore: start, uci: 'f2f3', mover: 'white', before: cp(30), after: cp(-200), lines: [{ score: cp(30), pv: ['e2e4'] }], inBook: true });
    expect(classifyMove(bad)).toBe('blunder');
    expect(classifyWithoutEngine(start, true)).toBe('book');
    expect(classifyWithoutEngine(start, false)).toBeNull();
  });
});

describe('classifyPly (analysis board path)', () => {
  it('classifies one move from the raw evaluations of both positions', () => {
    const before: PositionEval = {
      fen: QH4,
      score: cp(900),
      depth: 14,
      bestMove: 'f3h4',
      lines: [
        { multipv: 1, depth: 14, score: cp(900), pv: ['f3h4', 'g7g5'] },
        { multipv: 2, depth: 14, score: cp(40), pv: ['d2d3', 'h4h5'] },
      ],
    };
    const fa = fenAfter(QH4, 'f3h4');
    const after: PositionEval = { fen: fa, score: cp(880), depth: 14, bestMove: 'g7g5', lines: [{ multipv: 1, depth: 14, score: cp(880), pv: ['g7g5'] }] };
    expect(classifyPly({ before, after, uci: 'f3h4', mover: 'white', inBook: false, prevOpponentLoss: 40 }).classification).toBe('great');

    const fd = fenAfter(QH4, 'd2d3');
    const afterD3: PositionEval = { fen: fd, score: cp(50), depth: 14, bestMove: 'h4h5', lines: [{ multipv: 1, depth: 14, score: cp(50), pv: ['h4h5'] }] };
    expect(classifyPly({ before, after: afterD3, uci: 'd2d3', mover: 'white', inBook: false, prevOpponentLoss: 40 }).classification).toBe('miss');
  });
});
