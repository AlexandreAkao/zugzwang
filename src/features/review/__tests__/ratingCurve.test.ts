import { describe, expect, it } from 'vitest';
import {
  EMPTY_CURVE_DATA,
  K0,
  OBJECTIVE_CURVE,
  chesscomPool,
  gameCurve,
  kForRating,
  lichessSpeed,
  ratingSite,
  type RatingCurveData,
} from '../ratingCurve.ts';
import { chesscomToLichess } from '../ratingConversion.ts';

const DATA: RatingCurveData = {
  source: 'test',
  blitz: { a: Math.log(0.5 * K0), b: 0.3, c: 0, rmin: 800, rmax: 2400 },
  rapid: { a: Math.log(0.6 * K0), b: 0.3, c: 0, rmin: 800, rmax: 2400 },
  bullet: 'blitz',
};

describe('rating curve', () => {
  it('lichessSpeed follows the lichess rule', () => {
    for (const tc of ['180', '180+2', '15+10']) expect(lichessSpeed(tc)).toBe('blitz');
    for (const tc of ['300+5', '480', '600']) expect(lichessSpeed(tc)).toBe('rapid');
    for (const tc of ['60', '120+1']) expect(lichessSpeed(tc)).toBe('bullet');
    for (const tc of ['1/259200', '-']) expect(lichessSpeed(tc)).toBe('correspondence');
    expect(lichessSpeed(undefined)).toBe('blitz');
  });

  it('chesscomPool follows the chess.com rule', () => {
    for (const tc of ['300+5', '480', '180']) expect(chesscomPool(tc)).toBe('blitz');
    expect(chesscomPool('600')).toBe('rapid');
    expect(chesscomPool('60')).toBe('bullet');
    expect(chesscomPool('1/86400')).toBe('correspondence');
  });

  it('ratingSite recognises the two sites', () => {
    expect(ratingSite('Chess.com')).toBe('chesscom');
    expect(ratingSite('https://www.chess.com/game/live/1')).toBe('chesscom');
    expect(ratingSite('https://lichess.org/abcd1234')).toBe('lichess');
    expect(ratingSite('FIDE')).toBeNull();
    expect(ratingSite('')).toBeNull();
    expect(ratingSite(undefined)).toBeNull();
  });

  it('converts chess.com blitz 700 to lichess', () => {
    expect(chesscomToLichess(700, 'blitz', 'blitz')).toBeCloseTo(1225, 0);
    expect(chesscomToLichess(700, 'blitz', 'bullet')).toBeCloseTo(1180, 0);
    expect(chesscomToLichess(700, 'blitz', 'rapid')).toBeCloseTo(1425, 0);
  });

  it('converts another chess.com pool through blitz', () => {
    // chess.com rapid 995 is blitz 700 on the ChessGoals table.
    expect(chesscomToLichess(995, 'rapid', 'blitz')).toBeCloseTo(1225, 0);
    expect(chesscomToLichess(685, 'bullet', 'rapid')).toBeCloseTo(1425, 0);
  });

  it('kForRating evaluates the curve, clamps and falls back', () => {
    expect(kForRating(1500, 'blitz', DATA)).toBeCloseTo(0.5 * K0, 10);
    expect(kForRating(500, 'blitz', DATA)).toBe(kForRating(800, 'blitz', DATA));
    expect(kForRating(1500, 'bullet', DATA)).toBe(kForRating(1500, 'blitz', DATA));
    expect(kForRating(1500, 'rapid', EMPTY_CURVE_DATA)).toBeNull();
  });

  it('one k per side', () => {
    const curve = gameCurve({ Site: 'Chess.com', TimeControl: '180', WhiteElo: '676', BlackElo: '707' }, DATA);
    expect(curve.rated).toBe(true);
    expect(curve.white).toBeLessThan(curve.average);
    expect(curve.average).toBeLessThan(curve.black);
    expect(curve.white).toBe(kForRating(chesscomToLichess(676, 'blitz', 'blitz'), 'blitz', DATA));
    expect(curve.ratings).toEqual({ white: 676, black: 707 });
    expect(curve.site).toBe('chesscom');
  });

  it('an 8+0 chess.com game reads the blitz pool and uses the rapid curve', () => {
    const curve = gameCurve({ Site: 'Chess.com', TimeControl: '480', WhiteElo: '900', BlackElo: '950' }, DATA);
    expect(curve.white).toBe(kForRating(chesscomToLichess(900, 'blitz', 'rapid'), 'rapid', DATA));
  });

  it('falls back to the objective curve', () => {
    const base = { Site: 'Chess.com', TimeControl: '180', WhiteElo: '1000', BlackElo: '1000' };
    const { Site: _site, ...noSite } = base;
    const { BlackElo: _black, ...noBlack } = base;
    expect(gameCurve(noSite, DATA)).toEqual(OBJECTIVE_CURVE);
    expect(gameCurve({ ...base, Site: 'FIDE' }, DATA)).toEqual(OBJECTIVE_CURVE);
    expect(gameCurve({ ...base, TimeControl: '1/86400' }, DATA)).toEqual(OBJECTIVE_CURVE);
    for (const elo of ['?', '', '0', '1500?']) {
      expect(gameCurve({ ...base, WhiteElo: elo }, DATA)).toEqual(OBJECTIVE_CURVE);
    }
    expect(gameCurve(noBlack, DATA)).toEqual(OBJECTIVE_CURVE);
    expect(gameCurve(base, EMPTY_CURVE_DATA)).toEqual(OBJECTIVE_CURVE);
  });

  it('extreme ratings stay finite and clamped', () => {
    const low = chesscomToLichess(100, 'blitz', 'blitz');
    expect(Number.isFinite(low)).toBe(true);
    expect(Number.isFinite(chesscomToLichess(3300, 'blitz', 'blitz'))).toBe(true);
    const curve = gameCurve({ Site: 'Chess.com', TimeControl: '180', WhiteElo: '100', BlackElo: '3300' }, DATA);
    expect(curve.white).toBe(kForRating(low, 'blitz', DATA));
    expect(Number.isFinite(curve.white)).toBe(true);
    expect(curve.white).toBeGreaterThan(0);
    expect(curve.black).toBe(kForRating(2400, 'blitz', DATA));
    const lichess = gameCurve({ Site: 'https://lichess.org/x', TimeControl: '180', WhiteElo: '400', BlackElo: '450' }, DATA);
    expect(lichess.white).toBe(kForRating(800, 'blitz', DATA));
  });

  it('the calibrated table rates a chess.com blitz game', () => {
    const curve = gameCurve({ Site: 'Chess.com', TimeControl: '180', WhiteElo: '676', BlackElo: '707' });
    expect(curve.rated).toBe(true);
    for (const k of [curve.white, curve.black]) {
      expect(k).toBeGreaterThan(0.4 * K0);
      expect(k).toBeLessThan(0.7 * K0);
    }
    expect(curve.white).toBeLessThan(curve.black);
    const lichess = gameCurve({ Site: 'https://lichess.org/x', TimeControl: '600+5', WhiteElo: '1500', BlackElo: '1520' });
    expect(lichess.rated).toBe(true);
    const bullet = gameCurve({ Site: 'Chess.com', TimeControl: '60', WhiteElo: '800', BlackElo: '820' });
    expect(Number.isFinite(bullet.white)).toBe(true);
    expect(Number.isFinite(bullet.black)).toBe(true);
  });
});
