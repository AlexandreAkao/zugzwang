import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { saveGame } from '../../lib/games.ts';
import { saveJSON, STORAGE_PREFIX } from '../../lib/storage.ts';
import { OPENINGS } from '../openings/data/index.ts';
import { getLines } from '../openings/model/lines.ts';
import { recordLineResult } from '../openings/progressStore.ts';
import { seedMistakes } from '../review/__tests__/testUtils.ts';
import { buildPuzzles, matchingDrills } from '../review/drills.ts';
import { computeInsights } from '../review/insights.ts';
import { KEYS, loadIndex } from '../review/store.ts';
import { emptyClassCounts } from '../review/types.ts';
import { emptyStats, saveStats } from '../tactics/trainer.ts';
import { firstQueue, isFirstVisit, loadToday, queuePath, todayLabel, type TodayData } from './today.ts';

const GAMES_KEY = `${STORAGE_PREFIX}games`;

function withCounts(due: number, drills: number): TodayData {
  const base = loadToday();
  return {
    ...base,
    openings: { ...base.openings, dueForReview: due },
    review: { ...base.review, mistakesToDrill: drills },
  };
}

describe('today', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('picks the first queue with work', () => {
    expect(firstQueue(withCounts(2, 0))).toBe('openings');
    expect(firstQueue(withCounts(2, 3))).toBe('openings');
    expect(firstQueue(withCounts(0, 3))).toBe('drills');
    expect(firstQueue(withCounts(0, 0))).toBe('tactics');
    expect(queuePath('openings')).toBe('/openings/review');
    expect(queuePath('drills')).toBe('/review/train');
    expect(queuePath('tactics')).toBe('/tactics');
  });

  it('knows a first visit', () => {
    expect(isFirstVisit(loadToday())).toBe(true);

    saveStats({ ...emptyStats(), played: 1 });
    expect(isFirstVisit(loadToday())).toBe(false);

    localStorage.clear();
    recordLineResult(getLines(OPENINGS[0])[0].id, 0);
    expect(isFirstVisit(loadToday())).toBe(false);

    localStorage.clear();
    saveGame({ pgn: '1. e4 *', white: 'Você', black: 'Ana', result: '*', playerColor: 'white', source: 'pgn', playedAt: null });
    expect(isFirstVisit(loadToday())).toBe(false);
  });

  it('survives broken storage', () => {
    for (const raw of ['{"broken"', '[{"id":1}]', '[{"id":"a","white":"A","black":"B"}]']) {
      localStorage.setItem(GAMES_KEY, raw);
      const today = loadToday();
      expect(today.games).toEqual([]);
      expect(today.review.gamesReviewed).toBe(0);
      expect(today.tactics.rating).toBe(1500);
      expect(isFirstVisit(today)).toBe(true);
    }
  });

  it('keeps the well-formed games next to broken rows', () => {
    const good = saveGame({ pgn: '1. e4 *', white: 'Você', black: 'Ana', result: '*', playerColor: 'white', source: 'pgn', playedAt: null })!;
    const rows = JSON.parse(localStorage.getItem(GAMES_KEY)!) as unknown[];
    localStorage.setItem(GAMES_KEY, JSON.stringify([{ id: 1 }, ...rows, { id: 'b', white: 'A', black: 'B', result: 1 }]));
    expect(loadToday().games.map((g) => g.id)).toEqual([good.id]);
  });

  it('keeps a valid game next to a null row', () => {
    const good = saveGame({ pgn: '1. e4 *', white: 'Você', black: 'Ana', result: '*', playerColor: 'white', source: 'pgn', playedAt: null })!;
    const rows = JSON.parse(localStorage.getItem(GAMES_KEY)!) as unknown[];
    localStorage.setItem(GAMES_KEY, JSON.stringify([null, ...rows]));
    const today = loadToday();
    expect(today.games.map((g) => g.id)).toEqual([good.id]);
    expect(isFirstVisit(today)).toBe(false);
  });

  it('leaves out rows whose dates are not strings', () => {
    const good = saveGame({ pgn: '1. e4 *', white: 'Você', black: 'Ana', result: '*', playerColor: 'white', source: 'pgn', playedAt: null })!;
    const [row] = JSON.parse(localStorage.getItem(GAMES_KEY)!) as Record<string, unknown>[];
    const noImported = { ...row, id: 'x', importedAt: undefined };
    const numericPlayed = { ...row, id: 'y', playedAt: 5 };
    localStorage.setItem(GAMES_KEY, JSON.stringify([row, noImported, numericPlayed]));
    expect(loadToday().games.map((g) => g.id)).toEqual([good.id]);
  });

  it('writes the date in the active language', () => {
    const date = new Date(2026, 11, 15, 12);
    expect(todayLabel(date, 'pt-BR')).toBe('Terça-feira, 15 de dezembro');
    expect(todayLabel(date, 'en')).toBe('Tuesday, December 15');
  });

  it('counts serious errors per game', () => {
    expect(loadToday().review).toMatchObject({ seriousPerGame: null, weakness: null, weaknessDrills: 0 });

    const game = seedMistakes(4, true);
    // seedMistakes leaves the class counts empty; match them to its three mistakes and one inaccuracy.
    const index = loadIndex();
    index[game.id].counts = { white: { ...emptyClassCounts(), mistake: 3, inaccuracy: 1 }, black: emptyClassCounts() };
    saveJSON(KEYS.index, index);

    const insights = computeInsights([game], loadIndex(), 0);
    const { mistake, miss, blunder } = insights.counts;
    const review = loadToday().review;
    expect(review.seriousPerGame).toBe((mistake + miss + blunder) / insights.games);
    expect(review.seriousPerGame).toBe(3);
    expect(review.byPhase.map((p) => p.phase)).toEqual(['opening', 'middlegame', 'endgame']);
    expect(review.weakness).not.toBeNull();
    expect(review.weakness).toEqual(insights.weakness);
    const drills = matchingDrills(buildPuzzles([game], loadIndex()), { phase: insights.weakness!.phase }).length;
    expect(drills).toBeGreaterThan(0);
    expect(review.weaknessDrills).toBe(drills);
  });

  it('counts the opening lines started', () => {
    expect(loadToday().openings.linesStarted).toBe(0);
    recordLineResult(getLines(OPENINGS[0])[0].id, 3);
    expect(loadToday().openings.linesStarted).toBe(1);
  });
});
