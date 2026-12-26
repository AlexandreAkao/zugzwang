import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildGameReview, toIndexEntry } from '../analyze.ts';
import { chancesOfEntry, chancesOfReview, keepMistakesOf } from '../chances.ts';
import { K0 } from '../ratingCurve.ts';
import type { Color, GameReview, MoveClass, MoveReview, Motif, PositionEval } from '../types.ts';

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
