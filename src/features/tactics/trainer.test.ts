import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { saveJSON } from '../../lib/storage.ts';
import type { Puzzle } from './puzzles.ts';
import {
  DEFAULT_FILTERS,
  INITIAL_RATING,
  STATS_KEY,
  applyUci,
  emptyStats,
  expectedScore,
  filterPuzzles,
  isCorrectMove,
  loadSavedStats,
  pickPuzzle,
  ratingDelta,
  recordAttempt,
  userColor,
} from './trainer.ts';

// Black plays a setup move, then White (the user) answers.
const backRank: Puzzle = {
  id: 'test1',
  fen: '6k1/5ppp/8/8/8/8/r4PPP/3R2K1 b - - 0 1',
  moves: ['a2a1', 'd1a1'], // ...Ra1+?? Rxa1
  rating: 1000,
  themes: ['hangingPiece'],
};

const mateIn1: Puzzle = {
  id: 'test2',
  fen: '6k1/5ppp/8/8/8/8/r4PPP/3R2K1 b - - 0 1',
  moves: ['a2a3', 'd1d8'], // ...Ra3?? Rd8# (back-rank mate)
  rating: 900,
  themes: ['mateIn1', 'backRankMate'],
};

describe('tactics trainer logic', () => {
  it('derives the user color and applies UCI moves', () => {
    expect(userColor(backRank)).toBe('white');
    expect(applyUci(backRank.fen, 'a2a1')).toContain(' w ');
    expect(applyUci(backRank.fen, 'e1e2')).toBeNull();
  });

  it('accepts the solution move and any mating move on the last move', () => {
    const fen = applyUci(mateIn1.fen, mateIn1.moves[0])!;
    expect(isCorrectMove(mateIn1, 1, fen, 'd1d8')).toBe(true);
    expect(isCorrectMove(mateIn1, 1, fen, 'd1d7')).toBe(false);
    // Alternative mate: put a second rook so two moves mate.
    const alt: Puzzle = { ...mateIn1, fen: '6k1/5ppp/8/8/8/8/r4PPP/3RR1K1 b - - 0 1' };
    const altFen = applyUci(alt.fen, alt.moves[0])!;
    expect(isCorrectMove(alt, 1, altFen, 'e1e8')).toBe(true);
  });

  it('updates rating Elo-style with a provisional K', () => {
    expect(expectedScore(1500, 1500)).toBeCloseTo(0.5);
    expect(ratingDelta({ rating: 1500, played: 0 }, 1500, true)).toBe(24);
    expect(ratingDelta({ rating: 1500, played: 0 }, 1500, false)).toBe(-24);
    expect(ratingDelta({ rating: 1500, played: 100 }, 1500, true)).toBe(12);
    // Beating a much harder puzzle gains more than beating an easy one.
    expect(ratingDelta({ rating: 1500, played: 50 }, 1900, true)).toBeGreaterThan(ratingDelta({ rating: 1500, played: 50 }, 1100, true));
  });

  it('records attempts, streaks and per-theme accuracy', () => {
    let s = emptyStats();
    let r = recordAttempt(s, mateIn1, 'solved');
    s = r.stats;
    expect(r.delta).toBeGreaterThan(0);
    expect(s).toMatchObject({ played: 1, solved: 1, streak: 1, bestStreak: 1 });
    expect(s.themes.mateIn1).toEqual({ attempts: 1, solved: 1 });
    r = recordAttempt(s, backRank, 'assisted');
    expect(r.delta).toBe(0);
    s = r.stats;
    expect(s).toMatchObject({ played: 2, solved: 1, streak: 1 });
    r = recordAttempt(s, mateIn1, 'failed');
    s = r.stats;
    expect(r.delta).toBeLessThan(0);
    expect(s).toMatchObject({ played: 3, solved: 1, streak: 0, bestStreak: 1 });
    expect(s.themes.mateIn1).toEqual({ attempts: 2, solved: 1 });
    expect(s.recent.map((x) => x.ok)).toEqual([true, false, false]);
  });

  it('filters by theme/difficulty and avoids recent puzzles', () => {
    const pool: Puzzle[] = Array.from({ length: 20 }, (_, i) => ({ ...mateIn1, id: `p${i}`, rating: 800 + i * 70, themes: i % 2 ? ['fork'] : ['pin'] }));
    expect(filterPuzzles(pool, { theme: 'fork', difficulty: 'easy' }, 1500).every((p) => p.themes.includes('fork') && p.rating < 1300)).toBe(true);
    expect(filterPuzzles(pool, { theme: 'all', difficulty: 'hard' }, 1500).every((p) => p.rating >= 1700)).toBe(true);
    const auto = filterPuzzles(pool, { theme: 'all', difficulty: 'auto' }, 1200);
    expect(auto.length).toBeGreaterThanOrEqual(8);
    expect(auto.every((p) => Math.abs(p.rating - 1200) <= 400)).toBe(true);

    const stats = { ...emptyStats(), recent: pool.slice(0, 19).map((p) => ({ id: p.id, ok: true, at: '' })) };
    expect(pickPuzzle([backRank, mateIn1], DEFAULT_FILTERS, stats, backRank.id)).toBe(mateIn1);
    expect(pickPuzzle(pool, { theme: 'all', difficulty: 'auto' }, { ...stats, rating: 2100 }, undefined, () => 0)?.id).toBe('p19');
    expect(pickPuzzle(pool, { theme: 'nothing', difficulty: 'auto' }, stats)).toBeNull();
  });
});

describe('saved stats', () => {
  beforeEach(() => localStorage.clear());

  it('loadSavedStats falls back to defaults for non-numeric fields', () => {
    saveJSON(STATS_KEY, { rating: null, streak: 'x', played: 4, solved: Infinity });
    expect(loadSavedStats()).toMatchObject({ rating: INITIAL_RATING, streak: 0, played: 4, solved: 0, bestStreak: 0 });
  });
});

describe('mistake reviews', () => {
  const today = new Date(2027, 0, 1);
  const queued = { id: backRank.id, box: 1, due: '2027-01-01' };

  afterEach(() => {
    vi.useRealTimers();
  });

  it('queues a failure until local midnight even when the recent pool is exhausted', () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 31, 23, 50) });
    const { stats } = recordAttempt(emptyStats(), backRank, 'failed');
    expect(stats.reviews).toEqual([queued]);
    expect(pickPuzzle([backRank], DEFAULT_FILTERS, stats)).toBeNull();
    vi.setSystemTime(today);
    expect(pickPuzzle([mateIn1, backRank], DEFAULT_FILTERS, stats)).toBe(backRank);
  });

  it('picks the oldest due review matching the theme regardless of difficulty', () => {
    vi.useFakeTimers({ now: today });
    const stats = { ...emptyStats(), reviews: [queued, { ...queued, id: mateIn1.id, due: '2026-12-30' }] };
    const bank = [backRank, mateIn1];
    expect(pickPuzzle(bank, { theme: 'all', difficulty: 'hard' }, stats)).toBe(mateIn1);
    expect(pickPuzzle(bank, { theme: 'hangingPiece', difficulty: 'hard' }, stats)).toBe(backRank);
    expect(pickPuzzle(bank, { theme: 'fork', difficulty: 'hard' }, stats)).toBeNull();
  });

  it('preserves the queue on regular solves and retires a mistake after three clean reviews', () => {
    const initial = { ...emptyStats(), reviews: [queued] };
    const regular = recordAttempt(initial, mateIn1, 'solved', today).stats;
    expect(regular.reviews).toEqual([queued]);
    const first = recordAttempt(regular, backRank, 'solved', today).stats;
    expect(first.reviews).toEqual([{ ...queued, box: 2, due: '2027-01-04' }]);
    const second = recordAttempt(first, backRank, 'solved', new Date(2027, 0, 4)).stats;
    expect(second.reviews).toEqual([{ ...queued, box: 3, due: '2027-01-11' }]);
    const third = recordAttempt(second, backRank, 'solved', new Date(2027, 0, 11)).stats;
    expect(third).toEqual({ ...regular, reviews: [] });
  });

  it.each([
    ['solved', 3, '2027-01-08'],
    ['assisted', 2, '2027-01-02'],
    ['failed', 1, '2027-01-02'],
  ] as const)('reschedules the review when %s without changing any performance stats', (outcome, box, due) => {
    const stats = recordAttempt(emptyStats(), mateIn1, 'solved', today).stats;
    const before = { ...stats, reviews: [{ ...queued, box: 2 }] };
    const result = recordAttempt(before, backRank, outcome, today);
    expect(result).toEqual({ delta: 0, stats: { ...stats, reviews: [{ id: backRank.id, box, due }] } });
  });

  it('drops the oldest entry when a 201st mistake is added', () => {
    const reviews = Array.from({ length: 200 }, (_, i) => ({ ...queued, id: String(i) }));
    const full = { ...emptyStats(), reviews };
    const { stats } = recordAttempt(full, backRank, 'failed', new Date(2026, 11, 31));
    expect(stats.reviews).toEqual([...reviews.slice(1), queued]);
  });
});
