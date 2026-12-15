/// <reference types="node" />
import { writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { listGames, saveGame } from '../lib/games.ts';
import { saveJSON, STORAGE_PREFIX } from '../lib/storage.ts';
import { analyzePositions, hashPgn } from '../features/review/analyze.ts';
import { buildPuzzles } from '../features/review/drills.ts';
import { loadIndex, loadReview, saveReview } from '../features/review/store.ts';
import { DEFAULT_SETTINGS } from '../features/review/types.ts';
import { fakeEngine, fensOf, SCHOLAR_PGN, SCHOLAR_SANS, type FakeEval } from '../features/review/__tests__/testUtils.ts';
import { PUZZLES } from '../features/tactics/puzzles.ts';
import { emptyStats, filterPuzzles, loadStats, pickPuzzle, saveStats, type PuzzleFilters } from '../features/tactics/trainer.ts';
import { getOpening, OPENINGS } from '../features/openings/data/index.ts';
import { getLines } from '../features/openings/model/lines.ts';
import { dueLines } from '../features/openings/model/stats.ts';
import { addDays, type ProgressMap } from '../features/openings/model/srs.ts';
import { loadProgress, PROGRESS_KEY, todayISO } from '../features/openings/progressStore.ts';

const FILTERS: PuzzleFilters = { theme: 'skewer', difficulty: 'easy' };
const TARGET_PUZZLE = '007tv';
const SEEDED_AT = '2026-12-01T12:00:00.000Z';

/**
 * Writes the data the redesign captures need through the real domain modules (three saved games,
 * classified reviews of Alice × Bob and Bob × Carol, tactics filters and stats that leave only 007tv
 * to pick, three Caro-Kann lines in progress with two due today) and returns the `zugzwang:` localStorage pairs, ready to restore in a browser.
 */
async function seedRedesign(): Promise<Record<string, string>> {
  const game = saveGame({ pgn: SCHOLAR_PGN, white: 'Alice', black: 'Bob', result: '1-0', playerColor: 'black', source: 'pgn', playedAt: '2024.03.05' })!;
  saveGame({ pgn: '1. d4 d5 *', white: 'A', black: 'B', result: '*', playerColor: null, source: 'pgn', playedAt: null });

  // The classified review of the insights store fixture, kept in the real jsdom storage.
  const fens = fensOf(SCHOLAR_SANS);
  const table: Record<string, FakeEval> = {
    [fens[5]]: { score: { type: 'cp', value: 0 }, pv: ['g7g6'] },
    [fens[6]]: { score: { type: 'mate', value: 1 }, pv: ['h5f7'] },
  };
  const positions = await analyzePositions(fens, fakeEngine(table), DEFAULT_SETTINGS);
  saveReview(game, { version: 1, gameId: game.id, pgnHash: hashPgn(game.pgn), analyzedAt: SEEDED_AT, settings: DEFAULT_SETTINGS, positions });

  // A second reviewed game, so the insights trend has two points.
  const second = saveGame({ pgn: '1. d4 d5 2. c4 e6 *', white: 'Bob', black: 'Carol', result: '1-0', playerColor: 'white', source: 'pgn', playedAt: null })!;
  const secondPositions = await analyzePositions(fensOf(['d4', 'd5', 'c4', 'e6']), fakeEngine(), DEFAULT_SETTINGS);
  saveReview(second, { version: 1, gameId: second.id, pgnHash: hashPgn(second.pgn), analyzedAt: SEEDED_AT, settings: DEFAULT_SETTINGS, positions: secondPositions });

  // Every other easy skewer is recent, nothing is due: the trainer can only pick the target puzzle.
  saveJSON('tactics:filters', FILTERS);
  const base = emptyStats();
  const others = filterPuzzles(PUZZLES, FILTERS, base.rating).filter((p) => p.id !== TARGET_PUZZLE);
  saveStats({
    ...base,
    played: others.length,
    solved: others.length,
    themes: { fork: { attempts: 10, solved: 7 } },
    recent: others.map((p) => ({ id: p.id, ok: true, at: SEEDED_AT })),
    reviews: [],
  });

  // Caro-Kann progress, relative to the day the seed is written: Classical and Two Knights in box 1,
  // due since yesterday, and the Advance's Short System in box 2, due in three days.
  const today = todayISO();
  const caroKann = getLines(getOpening('caro-kann')!);
  const byName = (en: string) => caroKann.find((l) => l.name.en.endsWith(en))!.id;
  const progress: ProgressMap = {
    [byName('Classical (3.Nc3)')]: { box: 1, due: addDays(today, -1), lastReviewed: addDays(today, -2), reps: 1, lapses: 0 },
    [byName('Two Knights (2.Nc3)')]: { box: 1, due: addDays(today, -1), lastReviewed: addDays(today, -2), reps: 2, lapses: 1 },
    [byName('Short System (4.Nf3)')]: { box: 2, due: addDays(today, 3), lastReviewed: today, reps: 2, lapses: 0 },
  };
  saveJSON(PROGRESS_KEY, progress);

  const pairs: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)!;
    if (key.startsWith(STORAGE_PREFIX)) pairs[key] = localStorage.getItem(key)!;
  }
  return pairs;
}

it('loads a classified game and deterministically picks 007tv', async () => {
  localStorage.clear();
  const seed = await seedRedesign();
  const game = listGames().find((g) => g.pgn === SCHOLAR_PGN)!;
  const filters: PuzzleFilters = { theme: 'skewer', difficulty: 'easy' };
  expect(listGames()).toHaveLength(3);
  expect(loadReview(game)?.moves).toHaveLength(7);
  expect(loadIndex()[game.id].plies).toBe(7);
  expect(seed['zugzwang:review:analysis:' + game.id]).toBeDefined();
  const drills = buildPuzzles(listGames(), loadIndex());
  expect(drills).toHaveLength(1);
  expect(drills[0]).toMatchObject({ gameId: game.id, moveNumber: 3, color: 'black', playedSan: 'Nf6', bestMove: 'g7g6' });
  expect(pickPuzzle(PUZZLES, filters, loadStats())?.id).toBe('007tv');
  const recent = new Set(loadStats().recent.map((r) => r.id));
  expect(filterPuzzles(PUZZLES, filters, loadStats().rating).filter((p) => !recent.has(p.id)).map((p) => p.id)).toEqual(['007tv']);
  expect(seed['zugzwang:openings:progress']).toBeDefined();
  expect(dueLines(OPENINGS, loadProgress(), todayISO())).toHaveLength(2);
  expect(Object.keys(loadProgress())).toHaveLength(3);
  expect(getLines(getOpening('caro-kann')!).filter((l) => loadProgress()[l.id])).toHaveLength(3);

  const out = process.env.ZZ_CAPTURE_SEED;
  if (out) writeFileSync(out, `${JSON.stringify(seed, null, 2)}\n`);
});
