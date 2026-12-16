import { describe, expect, it } from 'vitest';
import { K0 } from '../ratingCurve.ts';
import {
  fitK,
  fitSmooth,
  increasingOn,
  parseLichessGame,
  validRange,
  type Bin,
  type CalibrationGame,
} from '../ratingCalibration.ts';

const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

describe('fitSmooth', () => {
  const xs = [-0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6];
  const make = (lnK: (x: number) => number): Bin[] => {
    const bins: Bin[] = [];
    for (const x of xs) {
      for (let cp = -800; cp <= 800; cp += 50) {
        bins.push({ x, cp, n: 100, s: 100 * sigmoid(Math.exp(lnK(x)) * cp) });
      }
    }
    return bins;
  };

  it('recovers known coefficients from synthetic data', () => {
    const a0 = Math.log(0.5 * K0);
    const line = fitSmooth(make((x) => a0 + 0.35 * x), false);
    expect(Math.abs(line.a - a0)).toBeLessThan(1e-3);
    expect(Math.abs(line.b - 0.35)).toBeLessThan(1e-3);
    expect(line.c).toBe(0);

    const curve = fitSmooth(make((x) => a0 + 0.35 * x - 0.1 * x * x), true);
    expect(Math.abs(curve.a - a0)).toBeLessThan(1e-3);
    expect(Math.abs(curve.b - 0.35)).toBeLessThan(1e-3);
    expect(Math.abs(curve.c + 0.1)).toBeLessThan(1e-3);
  });
});

describe('fitK', () => {
  it('recovers a single slope', () => {
    const k = 0.6 * K0;
    const bins = [];
    for (let cp = -900; cp <= 900; cp += 50) bins.push({ cp, n: 200, s: 200 * sigmoid(k * cp) });
    expect(Math.abs(fitK(bins) - k) / k).toBeLessThan(1e-3);
  });
});

describe('increasingOn', () => {
  it('checks the slope of ln k over the valid range', () => {
    expect(increasingOn({ b: 0.3, c: 0 }, 800, 2400)).toBe(true);
    expect(increasingOn({ b: 0.1, c: -0.5 }, 800, 2400)).toBe(false);
  });
});

/** 14 half-moves, 1.-7. in lichess movetext style, with eval and clock on every move. */
function movetext(opts: { eval?: (ply: number) => string | null; clk?: (ply: number) => string | null; plies?: number } = {}) {
  const sans = ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'd6'];
  const evalOf = opts.eval ?? ((ply: number) => (ply / 100).toFixed(2));
  const clkOf = opts.clk ?? (() => '0:03:00');
  const parts: string[] = [];
  for (let ply = 1; ply <= (opts.plies ?? sans.length); ply++) {
    const move = ply % 2 === 1 ? `${(ply + 1) / 2}. ${sans[ply - 1]}` : sans[ply - 1];
    const ev = evalOf(ply);
    const clk = clkOf(ply);
    const comment = [ev === null ? '' : `[%eval ${ev}]`, clk === null ? '' : `[%clk ${clk}]`].filter(Boolean).join(' ');
    parts.push(`${move} { ${comment} }`);
    if (ply % 2 === 0 && ply < sans.length) parts.push(`${ply / 2}... `.trim());
  }
  return `${parts.join(' ')} 0-1`;
}

const HEADERS = {
  Event: 'Rated Blitz game',
  Site: 'https://lichess.org/abcdefgh',
  Result: '0-1',
  WhiteElo: '1210',
  BlackElo: '1290',
  TimeControl: '180+2',
  Termination: 'Normal',
};

describe('parseLichessGame', () => {
  it('reads [%eval] and [%clk]', () => {
    const game = parseLichessGame(HEADERS, movetext());
    expect(game).not.toBeNull();
    expect(game?.speed).toBe('blitz');
    expect(game?.rating).toBe(1250);
    expect(game?.result).toBe(0);
    expect(game?.positions.map((p) => p.ply)).toEqual([10, 11, 12, 13, 14]);
    expect(game?.positions[0]).toEqual({ ply: 10, cp: 10 });
    expect(game?.positions[4]).toEqual({ ply: 14, cp: 14 });
  });

  it('rejects games the method excludes', () => {
    expect(parseLichessGame(HEADERS, movetext({ eval: () => null }))).toBeNull();
    expect(parseLichessGame({ ...HEADERS, WhiteElo: '1200', BlackElo: '1351' }, movetext())).toBeNull();
    expect(parseLichessGame({ ...HEADERS, Termination: 'Abandoned' }, movetext())).toBeNull();
    expect(parseLichessGame({ ...HEADERS, Termination: 'Rules infraction' }, movetext())).toBeNull();
    expect(parseLichessGame({ ...HEADERS, TimeControl: '-' }, movetext())).toBeNull();
    expect(parseLichessGame({ ...HEADERS, Result: '*' }, movetext())).toBeNull();
    expect(parseLichessGame({ ...HEADERS, WhiteElo: '1200', BlackElo: '1350' }, movetext())).not.toBeNull();
  });

  it('keeps time forfeits', () => {
    expect(parseLichessGame({ ...HEADERS, Termination: 'Time forfeit' }, movetext())).not.toBeNull();
  });

  it('drops mates and clamps cp', () => {
    const game = parseLichessGame(
      HEADERS,
      movetext({ eval: (ply) => (ply === 11 ? '#-3' : ply === 12 ? '14.2' : '0.50') }),
    );
    expect(game?.positions.map((p) => p.ply)).toEqual([10, 12, 13, 14]);
    expect(game?.positions.find((p) => p.ply === 12)?.cp).toBe(1000);
  });

  describe('clock filter at 25% of base, with increment', () => {
    // "180+2": the limit is 45 s.
    const plies = (clk: (ply: number) => string) =>
      parseLichessGame(HEADERS, movetext({ clk }))?.positions.map((p) => p.ply) ?? [];

    it('drops the position when the mover is below the limit, until his next reading', () => {
      // White reads 0:00:44 at ply 11: positions 11 and 12 (his clock is still low) go, 13 is back.
      expect(plies((ply) => (ply === 11 ? '0:00:44' : '0:03:00'))).toEqual([10, 13, 14]);
    });

    it('keeps the position at exactly the limit, and readings above the base', () => {
      expect(plies((ply) => (ply === 11 ? '0:00:45' : '0:03:02'))).toEqual([10, 11, 12, 13, 14]);
    });

    it('uses the last reading of the side that did not move', () => {
      // White reads 0:00:30 at ply 9; black's reply at ply 10 is fine, but white's clock is still low there.
      expect(plies((ply) => (ply === 9 ? '0:00:30' : '0:03:00'))).toEqual([11, 12, 13, 14]);
    });

    it('counts the base time before the first reading', () => {
      const text = movetext({ clk: (ply) => (ply < 10 ? null : '0:03:00') });
      expect(parseLichessGame(HEADERS, text)?.positions.map((p) => p.ply)).toEqual([10, 11, 12, 13, 14]);
    });
  });
});

describe('validRange', () => {
  it('counts games per 100-point band', () => {
    const games: CalibrationGame[] = [];
    const add = (rating: number, count: number) => {
      for (let i = 0; i < count; i++) games.push({ speed: 'blitz', rating, result: 1, positions: [] });
    };
    add(1250, 1000);
    add(1350, 1000);
    add(1450, 999);
    expect(validRange(games, 1000)).toEqual({ rmin: 1200, rmax: 1399 });
    expect(validRange(games.slice(0, 10), 1000)).toBeNull();
  });

  it('spans from the lowest to the highest qualifying band, gaps included', () => {
    const games: CalibrationGame[] = [];
    const add = (rating: number, count: number) => {
      for (let i = 0; i < count; i++) games.push({ speed: 'blitz', rating, result: 1, positions: [] });
    };
    add(1250, 1000);
    add(1350, 999);
    add(1550, 1000);
    expect(validRange(games, 1000)).toEqual({ rmin: 1200, rmax: 1599 });
  });
});
