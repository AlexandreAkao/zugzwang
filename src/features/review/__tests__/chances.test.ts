import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoredGame } from '../../../lib/games.ts';
import { DATA_VERSION_KEY, runMigrations } from '../../../migrations.ts';
import { buildGameReview, toIndexEntry } from '../analyze.ts';
import { chancesOfEntry, chancesOfReview, keepMistakesOf } from '../chances.ts';
import { buildPuzzles, loadDrillStates, recordDrillResult } from '../drills.ts';
import { K0 } from '../ratingCurve.ts';
import { loadIndex } from '../store.ts';
import type { Color, GameReview, MoveClass, MoveReview, Motif, PositionEval, ReviewIndexEntry } from '../types.ts';

const fixture = (name: string) => readFileSync(join(process.cwd(), 'src/features/review/__tests__/fixtures', name), 'utf8');

/** The rated reference game (676 vs 707), with the classes of `ratedGame.test.ts`. */
function ratedReview(): GameReview {
  const positions = JSON.parse(fixture('rated-game-d18.json')) as PositionEval[];
  return buildGameReview('rated', fixture('rated-game.pgn'), positions, { depth: 18, movetimeMs: null, multiPv: 2 }, '2026-12-26T00:00:00Z', {
    book: null,
    curve: { white: 0.5 * K0, black: 0.5 * K0, average: 0.5 * K0, rated: true, site: 'chesscom', ratings: { white: 676, black: 707 } },
  });
}

/** Moves from ply 1 on: class, the mover's win% after the move and the motifs of its explanation. */
function moves(...list: [MoveClass, number, Motif[]?][]): MoveReview[] {
  return list.map(([classification, winAfter, motifs = []], i) => ({
    ply: i + 1, color: (i % 2 ? 'black' : 'white') as Color, classification, winAfter, motifs,
  })) as MoveReview[];
}

describe('chances the opponent gave', () => {
  it('are serious mistakes that leave 60% or more, taken unless the reply is serious too', () => {
    const { white, black } = chancesOfReview(moves(
      ['best', 50],
      ['blunder', 30], // black errs: white has 70%
      ['best', 70], // taken
      ['mistake', 40], // exactly 60% for white
      ['miss', 55], // given back
      ['blunder', 41], // 59% for white: not a chance
      ['good', 59],
    ));
    expect(white).toEqual([
      { ply: 2, kind: 'other', taken: true },
      { ply: 4, kind: 'other', taken: false },
    ]);
    expect(black).toEqual([]);
  });

  it('need a reply that was a choice', () => {
    // A forced recapture, then a blunder that ends the game (resignation, flag).
    expect(chancesOfReview(moves(['blunder', 10], ['forced', 90], ['blunder', 5])).black).toEqual([]);
  });

  it.each<[Motif[], string]>([
    [['hanging_piece', 'allowed_mate'], 'mate'],
    [['hanging_piece'], 'material'],
    [['material_loss'], 'material'],
    [['bad_trade'], 'material'],
    [['lost_advantage', 'missed_tactic'], 'other'],
    [[], 'other'],
  ])('%j is a chance of kind %s', (motifs, kind) => {
    expect(chancesOfReview(moves(['blunder', 10, motifs], ['best', 90])).black).toEqual([{ ply: 1, kind, taken: true }]);
  });
});

describe('index entry', () => {
  const review = ratedReview();

  it('finds the same chances in an entry saved before they were recorded', () => {
    const { chances, ...old } = toIndexEntry(review);
    expect(chances).toEqual(chancesOfReview(review.moves));
    expect(chancesOfEntry(old)).toEqual(chances);
    // 13...a5, 15...b6 and 17...Ba6 went unpunished (14.Rc1, 16.Ne5, 18.Re1); 18...Qe7 did not (19.Rxc6).
    expect(chances!.white.map((c) => [c.ply, c.taken])).toEqual([[26, false], [30, false], [34, false], [36, true]]);
    // 25.Qxa5 gave the queen away.
    expect(chances!.black).toEqual([{ ply: 49, kind: 'material', taken: true }]);
  });

  it('keeps only the player\'s mistakes, and the chances of both', () => {
    const both = toIndexEntry(review);
    const white = toIndexEntry(review, 'white');
    expect(both.mistakesOf).toBeUndefined();
    expect(new Set(both.mistakes.map((m) => m.color))).toEqual(new Set(['white', 'black']));
    expect(white.mistakesOf).toBe('white');
    expect(white.mistakes).toEqual(both.mistakes.filter((m) => m.color === 'white'));
    expect(white.chances).toEqual(both.chances);
    expect(JSON.stringify(white).length).toBeLessThan(0.65 * JSON.stringify(both).length);
  });

  it('cannot turn one player\'s entry into the other\'s', () => {
    const white = toIndexEntry(review, 'white');
    expect(keepMistakesOf(white, 'black')).toBeNull();
    expect(keepMistakesOf(white, 'white')).toBe(white);
    expect(keepMistakesOf(white, null)).toBe(white);
  });
});

describe('reviews saved before data version 3', () => {
  const setRaw = (key: string, value: unknown) => localStorage.setItem(`zugzwang:${key}`, JSON.stringify(value));
  const game = (id: string, playerColor: Color | null) => ({ id, playerColor, white: 'A', black: 'B', pgn: '', result: '*' }) as StoredGame;
  /** An entry the way version 2 wrote it: both colors' mistakes, no chances. */
  function oldEntry(gameId: string): ReviewIndexEntry {
    const entry = { ...toIndexEntry(ratedReview()), gameId };
    delete entry.chances;
    return entry;
  }
  const games = [game('w', 'white'), game('b', 'black'), game('unknown', null)];

  beforeEach(() => {
    localStorage.clear();
    setRaw(DATA_VERSION_KEY, 2);
    setRaw('games', games);
    setRaw('review:index', Object.fromEntries(games.map((g) => [g.id, oldEntry(g.id)])));
  });

  it('get the chances and lose only the opponent\'s mistakes, without the engine', () => {
    const drills = buildPuzzles(games, loadIndex());
    recordDrillResult(drills[0].id, true);
    const progress = loadDrillStates();
    expect(runMigrations(localStorage)).toEqual([3]);

    const index = loadIndex();
    const expected = toIndexEntry(ratedReview(), 'white');
    expect(index.w).toEqual({ ...expected, gameId: 'w' });
    expect(new Set(index.b.mistakes.map((m) => m.color))).toEqual(new Set(['black']));
    expect(new Set(index.unknown.mistakes.map((m) => m.color))).toEqual(new Set(['white', 'black']));
    expect(index.unknown.chances).toEqual(expected.chances);
    expect(buildPuzzles(games, index)).toEqual(drills);
    expect(loadDrillStates()).toEqual(progress);
  });

  it('keep what a newer save already got right', () => {
    // As when the first try failed and games were reviewed before the next one.
    const other = { ...toIndexEntry(ratedReview(), 'black'), gameId: 'w' };
    const exact = { ...toIndexEntry(ratedReview()), gameId: 'unknown', chances: { white: [{ ply: 2, kind: 'mate', taken: true }], black: [] } };
    setRaw('review:index', { w: other, unknown: exact, b: oldEntry('b') });
    expect(runMigrations(localStorage)).toEqual([3]);
    expect(loadIndex()).toMatchObject({ w: other, unknown: exact, b: { mistakesOf: 'black' } });
  });

  it('leave an unreadable entry as it is and convert the others', () => {
    const broken = { gameId: 'b', mistakes: null };
    setRaw('review:index', { b: broken, w: oldEntry('w') });
    runMigrations(localStorage);
    expect(loadIndex().b).toEqual(broken);
    expect(loadIndex().w.mistakesOf).toBe('white');
  });

  it('stay as they are, to be converted next time, when the write fails', () => {
    const before = localStorage.getItem('zugzwang:review:index');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    expect(runMigrations(localStorage)).toEqual([]);
    setItem.mockRestore();
    warn.mockRestore();
    expect(localStorage.getItem('zugzwang:review:index')).toBe(before);
    expect(runMigrations(localStorage)).toEqual([3]);
  });
});
