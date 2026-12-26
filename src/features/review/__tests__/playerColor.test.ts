import { beforeEach, describe, expect, it } from 'vitest';
import { getGame, saveGame, type StoredGame } from '../../../lib/games.ts';
import { removeKey } from '../../../lib/storage.ts';
import { analyzePositions, hashPgn } from '../analyze.ts';
import { buildPuzzles } from '../drills.ts';
import { detectColors, importGames } from '../importGames.ts';
import { KEYS, loadIndex, loadReview, saveReview, setPlayerColor } from '../store.ts';
import { DEFAULT_SETTINGS, type Color } from '../types.ts';
import { fakeEngine, fensOf } from './testUtils.ts';

const SANS = ['f3', 'e5', 'g4', 'd6', 'e4', 'Ke7'];
const FENS = fensOf(SANS);
const PGN = '[White "Ana"]\n[Black "Bia"]\n\n1. f3 e5 2. g4 d6 3. e4 Ke7 *';
/** White POV, by position: White blunders with 2. g4, Black gives it back with 2...d6 and blunders with 3...Ke7. */
const CP = [0, 0, 0, -900, 0, 0, 900];

async function saveReviewed(playerColor: Color | null): Promise<StoredGame> {
  const game = saveGame({ pgn: PGN, white: 'Ana', black: 'Bia', result: '*', playerColor, source: 'pgn', playedAt: null })!;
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

  it('go away with the entry when the color changes and the analysis is gone', async () => {
    const game = await saveReviewed('white');
    evict(game.id);
    setPlayerColor(game.id, 'black');
    // Back to "not reviewed", rather than a reviewed game with no mistakes.
    expect(entry(game.id)).toBeUndefined();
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

  it('are corrected when the review is opened after another version changed the color', async () => {
    const game = await saveReviewed('white');
    const stored = JSON.parse(localStorage.getItem('zugzwang:games')!) as StoredGame[];
    localStorage.setItem('zugzwang:games', JSON.stringify([{ ...stored[0], playerColor: 'black' }]));
    loadReview(getGame(game.id)!);
    expect(colors(game.id)).toEqual(['black']);
  });
});
