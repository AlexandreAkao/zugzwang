import { beforeEach, describe, expect, it } from 'vitest';
import { getGame, listGames, saveGame, type GameSource, type StoredGame } from '../../../lib/games.ts';
import { removeKey, saveJSON } from '../../../lib/storage.ts';
import { analyzePositions, hashPgn } from '../analyze.ts';
import { buildPuzzles } from '../drills.ts';
import { detectColors, importGames } from '../importGames.ts';
import { computeInsights } from '../insights.ts';
import { KEYS, loadIndex, loadReview, refreshStaleIndex, saveReview, setPlayerColor } from '../store.ts';
import { getReviewSummary } from '../summary.ts';
import { DEFAULT_SETTINGS, type Color } from '../types.ts';
import { fakeEngine, fensOf } from './testUtils.ts';

const SANS = ['f3', 'e5', 'g4', 'd6', 'e4', 'Ke7'];
const FENS = fensOf(SANS);
const PGN = '[White "Ana"]\n[Black "Bia"]\n\n1. f3 e5 2. g4 d6 3. e4 Ke7 *';
/** White POV, by position: White blunders with 2. g4, Black gives it back with 2...d6 and blunders with 3...Ke7. */
const CP = [0, 0, 0, -900, 0, 0, 900];

async function saveReviewed(playerColor: Color | null, pgn = PGN, source: GameSource = 'pgn'): Promise<StoredGame> {
  const game = saveGame({ pgn, white: 'Ana', black: 'Bia', result: '*', playerColor, source, playedAt: null })!;
  const table = Object.fromEntries(FENS.map((fen, i) => [fen, { score: { type: 'cp' as const, value: CP[i] }, pv: [['g1h3', 'g8f6', 'g1h3', 'd8h4', 'g1h3', 'g8f6', 'g1h3'][i]] }]));
  const positions = await analyzePositions(FENS, fakeEngine(table), DEFAULT_SETTINGS);
  saveReview(game, { version: 1, gameId: game.id, pgnHash: hashPgn(game.pgn), analyzedAt: '2026-12-26T10:00:00Z', settings: DEFAULT_SETTINGS, positions });
  return game;
}

const entry = (id: string) => loadIndex()[id];
const colors = (id: string) => [...new Set(entry(id).mistakes.map((m) => m.color))].sort();
const evict = (id: string) => removeKey(KEYS.analysis(id));

beforeEach(() => localStorage.clear());

describe('the mistakes kept for a reviewed game', () => {
  it('are the player\'s when the color is known, and both players\' when it is not', async () => {
    const known = await saveReviewed('white');
    expect(colors(known.id)).toEqual(['white']);
    expect(entry(known.id).chances!.black).toEqual([{ ply: 3, kind: expect.any(String), taken: false }]);

    localStorage.clear();
    const unknown = await saveReviewed(null);
    expect(colors(unknown.id)).toEqual(['black', 'white']);
  });

  it('are cut to the color set later, even after the analysis was evicted', async () => {
    const game = await saveReviewed(null);
    evict(game.id);
    expect(setPlayerColor(game.id, 'black')).toMatchObject({ playerColor: 'black' });
    expect(getGame(game.id)?.playerColor).toBe('black');
    expect(colors(game.id)).toEqual(['black']);
  });

  it('are built again when the color changes and the analysis is still there', async () => {
    const game = await saveReviewed('white');
    setPlayerColor(game.id, 'black');
    expect(colors(game.id)).toEqual(['black']);
    expect(entry(game.id).mistakesOf).toBe('black');
    expect(buildPuzzles([getGame(game.id)!], loadIndex()).every((p) => p.color === 'black')).toBe(true);
  });

  it('leave the game as not reviewed while its color has none saved, and come back with the first color', async () => {
    const game = await saveReviewed('white');
    evict(game.id);
    const before = { entry: entry(game.id), drills: buildPuzzles(listGames(), loadIndex()) };
    expect(before.drills).not.toEqual([]);

    setPlayerColor(game.id, 'black');
    // Not a reviewed game with wrong or missing mistakes.
    expect(getReviewSummary()).toMatchObject({ gamesReviewed: 0, seriousPerGame: null, avgAccuracy: null });
    expect(buildPuzzles(listGames(), loadIndex())).toEqual([]);

    setPlayerColor(game.id, 'white');
    expect(entry(game.id)).toEqual(before.entry);
    expect(buildPuzzles(listGames(), loadIndex())).toEqual(before.drills);
    expect(getReviewSummary().gamesReviewed).toBe(1);
  });

  it('survive the color going back to unknown, and the same color again', async () => {
    const game = await saveReviewed('white');
    evict(game.id);
    const before = entry(game.id);
    setPlayerColor(game.id, null);
    expect(entry(game.id)).toEqual(before);
    setPlayerColor(game.id, 'white');
    expect(entry(game.id)).toEqual(before);
  });

  it('follow the color found from usernames', async () => {
    const game = await saveReviewed(null);
    expect(detectColors(['bia'])).toBe(1);
    expect(colors(game.id)).toEqual(['black']);
  });

  it('follow the color that a repeated import brings', async () => {
    const game = await saveReviewed(null);
    importGames([{ pgn: PGN, white: 'Ana', black: 'Bia', result: '*', playedAt: null, opening: null, playerColor: 'white' }], 'pgn', []);
    expect(getGame(game.id)?.playerColor).toBe('white');
    expect(colors(game.id)).toEqual(['white']);
  });

  it('follow the color that a repeated Lichess import brings', async () => {
    const pgn = PGN.replace('[White', '[Site "https://lichess.org/abcd1234"]\n[White');
    const game = await saveReviewed(null, pgn, 'lichess');
    importGames([{ pgn, white: 'Ana', black: 'Bia', result: '*', playedAt: null, opening: null, playerColor: 'black' }], 'lichess', []);
    expect(getGame(game.id)?.playerColor).toBe('black');
    expect(colors(game.id)).toEqual(['black']);
  });

  describe('when a tab with an older version changed the color', () => {
    async function changedElsewhere() {
      const game = await saveReviewed('white');
      const stored = JSON.parse(localStorage.getItem('zugzwang:games')!) as StoredGame[];
      localStorage.setItem('zugzwang:games', JSON.stringify([{ ...stored[0], playerColor: 'black' }]));
      return getGame(game.id)!;
    }

    it('are corrected when the review is opened', async () => {
      const game = await changedElsewhere();
      loadReview(game);
      expect(colors(game.id)).toEqual(['black']);
    });

    it('are corrected by the statistics page', async () => {
      const game = await changedElsewhere();
      // Up to date except for the color.
      saveJSON(KEYS.index, { [game.id]: { ...entry(game.id), classifier: 99 } });
      expect(await refreshStaleIndex()).toBe(1);
      expect(colors(game.id)).toEqual(['black']);
      expect(await refreshStaleIndex()).toBe(0);
    });

    it('count for nothing without the analysis', async () => {
      const game = await changedElsewhere();
      evict(game.id);
      expect(await refreshStaleIndex()).toBe(0);
      const { games, counts, chances } = computeInsights(listGames(), loadIndex());
      expect({ games, blunders: counts.blunder, chances: chances.total }).toEqual({ games: 0, blunders: 0, chances: 0 });
    });
  });
});

describe('a damaged index entry', () => {
  async function saveDamaged(entryValue: unknown) {
    const game = await saveReviewed('white');
    saveJSON(KEYS.index, { [game.id]: entryValue });
    return game;
  }

  it.each([
    ['null', null],
    ['one without mistakes', { analyzedAt: '2026-12-26T10:00:00Z', classifier: 99, mistakes: null }],
  ])('(%s) counts as not reviewed and is built again from the analysis', async (_, value) => {
    const game = await saveDamaged(value);
    expect(getReviewSummary().gamesReviewed).toBe(0);
    expect(buildPuzzles(listGames(), loadIndex())).toEqual([]);
    expect(loadReview(game)).not.toBeNull();
    expect(colors(game.id)).toEqual(['white']);
  });

  it('does not stop the color from changing, nor a repeated import', async () => {
    const damaged = { analyzedAt: '2026-12-26T10:00:00Z', classifier: 99, mistakes: null };
    const game = await saveDamaged(damaged);
    setPlayerColor(game.id, 'black');
    expect(colors(game.id)).toEqual(['black']);

    evict(game.id);
    saveJSON(KEYS.index, { [game.id]: damaged });
    expect(setPlayerColor(game.id, 'white')).toMatchObject({ playerColor: 'white' });
    setPlayerColor(game.id, null);
    importGames([{ pgn: PGN, white: 'Ana', black: 'Bia', result: '*', playedAt: null, opening: null, playerColor: 'white' }], 'pgn', []);
    expect(getGame(game.id)?.playerColor).toBe('white');
  });

  it('is repaired by the statistics page', async () => {
    const game = await saveDamaged(null);
    expect(await refreshStaleIndex()).toBe(1);
    expect(colors(game.id)).toEqual(['white']);
  });
});
