import { beforeEach, describe, expect, it } from 'vitest';
import { countGames, deleteGame, deleteGames, displayPlayerName, getGame, listGames, saveGame, updateGame } from './games.ts';
import { loadJSON, removeKey, saveJSON } from './storage.ts';

const base = {
  pgn: '1. e4 e5 2. Nf3 Nc6 *',
  white: 'A',
  black: 'B',
  result: '*',
  playerColor: 'white' as const,
  source: 'pgn' as const,
  playedAt: null,
};

describe('storage', () => {
  beforeEach(() => localStorage.clear());

  it('prefixes keys and round-trips JSON', () => {
    saveJSON('x', { a: 1 });
    expect(localStorage.getItem('zugzwang:x')).toBe('{"a":1}');
    expect(loadJSON('x', null)).toEqual({ a: 1 });
    removeKey('x');
    expect(loadJSON('x', 'fallback')).toBe('fallback');
  });

  it('returns fallback on corrupt JSON', () => {
    localStorage.setItem('zugzwang:bad', '{nope');
    expect(loadJSON('bad', 42)).toBe(42);
  });
});

describe('games', () => {
  beforeEach(() => localStorage.clear());

  it('saves, gets, updates and deletes', () => {
    const g = saveGame(base)!;
    expect(g.id).toBeTruthy();
    expect(g.importedAt).toBeTruthy();
    expect(getGame(g.id)).toEqual(g);
    expect(updateGame(g.id, { opening: 'Italiana' })?.opening).toBe('Italiana');
    expect(updateGame('missing', { opening: 'x' })).toBeUndefined();
    deleteGame(g.id);
    expect(getGame(g.id)).toBeUndefined();
  });

  it('deletes several games in one write and ignores ids it does not know', () => {
    const a = saveGame({ ...base, pgn: '1. d4 *' })!;
    const b = saveGame({ ...base, pgn: '1. c4 *' })!;
    const kept = saveGame({ ...base, pgn: '1. Nf3 *' })!;
    deleteGames([a.id, b.id, 'missing']);
    expect(listGames().map((g) => g.id)).toEqual([kept.id]);
    deleteGames([]);
    expect(listGames().map((g) => g.id)).toEqual([kept.id]);
  });

  it('dedupes identical PGN', () => {
    const a = saveGame(base)!;
    const b = saveGame({ ...base, pgn: `${base.pgn}\n` })!;
    expect(b.id).toBe(a.id);
    expect(listGames()).toHaveLength(1);
  });

  it('lists newest first', () => {
    saveGame({ ...base, pgn: '1. d4 *', playedAt: '2024.01.01' });
    saveGame({ ...base, pgn: '1. c4 *', playedAt: '2025-06-01T10:00:00.000Z' });
    saveGame({ ...base, pgn: '1. Nf3 *', playedAt: '2024-12-31' });
    expect(listGames().map((g) => g.pgn)).toEqual(['1. c4 *', '1. Nf3 *', '1. d4 *']);
  });

  it('skips rows that are not objects', () => {
    const g = saveGame(base)!;
    const rows = JSON.parse(localStorage.getItem('zugzwang:games')!) as unknown[];
    localStorage.setItem('zugzwang:games', JSON.stringify([null, ...rows, 7]));
    expect(listGames().map((x) => x.id)).toEqual([g.id]);
    expect(getGame(g.id)).toEqual(g);
    deleteGame(g.id);
    expect(getGame(g.id)).toBeUndefined();
    expect(listGames()).toEqual([]);
  });

  it('array rows are dropped like other non-object rows', () => {
    const g = saveGame(base)!;
    const rows = JSON.parse(localStorage.getItem('zugzwang:games')!) as unknown[];
    localStorage.setItem('zugzwang:games', JSON.stringify([[], ...rows, ['x']]));
    expect(listGames().map((x) => x.id)).toEqual([g.id]);
    expect(countGames()).toBe(1);
  });

  it('sorts rows whose dates are not strings', () => {
    const g = saveGame(base)!;
    const rows = JSON.parse(localStorage.getItem('zugzwang:games')!) as Record<string, unknown>[];
    const odd = [{ ...rows[0], id: 'n', pgn: '1. d4 *', playedAt: 5 }, { ...rows[0], id: 'm', pgn: '1. c4 *', importedAt: undefined }];
    localStorage.setItem('zugzwang:games', JSON.stringify([...rows, ...odd]));
    expect(listGames().map((x) => x.id)).toEqual([g.id, 'n', 'm']);
  });
});

describe('displayPlayerName', () => {
  it('localizes the app labels and passes other names through', () => {
    expect(displayPlayerName('Você', 'en')).toBe('You');
    expect(displayPlayerName('You', 'pt-BR')).toBe('Você');
    expect(displayPlayerName('Stockfish nível 3', 'en')).toBe('Stockfish level 3');
    expect(displayPlayerName('Stockfish level 8', 'pt-BR')).toBe('Stockfish nível 8');
    expect(displayPlayerName('Magnus')).toBe('Magnus');
    expect(displayPlayerName('Stockfish nível 3')).toBe('Stockfish nível 3');
  });
});
