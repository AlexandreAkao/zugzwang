import { cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { listGames, saveGame, updateGame } from '../../../lib/games.ts';
import { dismissStorageFailure, saveJSON, setStorageReclaimer, STORAGE_PREFIX, subscribeStorageFailure, useStorageFailure } from '../../../lib/storage.ts';
import { QuotaStorage } from '../../../test/quotaStorage.ts';
import { analyzePositions, hashPgn } from '../analyze.ts';
import { importGames } from '../importGames.ts';
import ImportView from '../ImportView.tsx';
import { reclaimAnalyses } from '../reclaimAnalyses.ts';
import { KEYS, loadAnalysis, loadDraft, loadIndex, saveDraft, saveReview } from '../store.ts';
import { DEFAULT_SETTINGS, type StoredAnalysis } from '../types.ts';
import { fakeEngine, fensOf } from './testUtils.ts';

const base = { pgn: '1. e4 *', white: 'A', black: 'B', result: '*', playerColor: null, source: 'pgn' as const, playedAt: null, opening: null };
const game = { ...base, id: 'current', importedAt: '2026-01-01' };
const fens = fensOf(['e4']);
let store: QuotaStorage;

beforeEach(() => {
  setStorageReclaimer(reclaimAnalyses);
  store = new QuotaStorage();
  vi.stubGlobal('localStorage', store);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  dismissStorageFailure();
  setStorageReclaimer(null);
});

it('reports whether the write succeeded, including injected and unavailable stores', () => {
  store.quota = 15;
  expect(saveJSON('a', 1, store)).toBe(true);
  const notify = vi.fn();
  const unsubscribe = subscribeStorageFailure(notify);
  expect(saveJSON('a', 'too large', store)).toBe(false);
  expect(notify).toHaveBeenCalledOnce();
  unsubscribe();
  expect(saveJSON('a', 1, null)).toBe(false);
});

it('never returns an unpersisted game or update', () => {
  const saved = saveGame(base)!;
  store.quota = store.used;
  expect(saveGame({ ...base, pgn: '1. d4 *' })).toBeNull();
  expect(updateGame(saved.id, { opening: 'King’s Pawn' })).toBeUndefined();
  expect(saveGame(base)).toEqual(saved);
});

it('counts only persisted games, even in a partially successful batch', () => {
  store.quota = 320;
  const result = importGames([base, base, { ...base, pgn: '1. d4 *', white: 'A'.repeat(400) }], 'pgn', []);
  expect(result).toEqual({ added: listGames(), duplicates: 1, failed: 1 });
  expect(result.added).toHaveLength(1);
});

it('reports the PGN error without a dead link and keeps the input for retry', () => {
  store.quota = 0;
  render(<MemoryRouter><ImportView /></MemoryRouter>);
  const input = screen.getByLabelText('Texto do PGN');
  fireEvent.change(input, { target: { value: base.pgn } });
  fireEvent.click(screen.getByRole('button', { name: 'Importar PGN' }));
  expect(screen.getByRole('alert')).toHaveTextContent(/Não foi possível salvar 1 partida/);
  expect(screen.queryByText(/partida importada/)).toBeNull();
  expect(screen.queryByRole('link', { name: 'Revisar' })).toBeNull();
  expect(input).toHaveValue(base.pgn);
});

/** An analysis of `game`, saved like any reviewed game (reviews of unsaved games are not stored). */
async function analysis(...otherIds: string[]): Promise<StoredAnalysis> {
  saveJSON('games', [game, ...otherIds.map((id) => ({ ...game, id }))]);
  return {
    version: 1, gameId: game.id, analyzedAt: '2026-01-01', pgnHash: hashPgn(game.pgn),
    settings: DEFAULT_SETTINGS, positions: await analyzePositions(fens, fakeEngine(), DEFAULT_SETTINGS),
  };
}

it('keeps the draft and previous analysis if the replacement cannot fit', async () => {
  const next = await analysis();
  saveDraft(game.id, { ...next, positions: [next.positions[0], null] });
  const previous = { ...next, analyzedAt: '2024-01-01', positions: [] };
  saveJSON(KEYS.analysis(game.id), previous);
  store.quota = store.used;
  expect(saveReview(game, next).stored).toBe(false);
  expect(loadDraft(game, fens)).not.toBeNull();
  expect(loadAnalysis(game.id)).toEqual(previous);
});

it('evicts raw analyses oldest first, stops as soon as the write fits and keeps index entries', async () => {
  const next = await analysis('a', 'b', 'c');
  for (const [id, year] of [['a', '2025'], ['c', '2023'], ['b', '2024']]) {
    saveReview({ ...game, id }, { ...next, gameId: id, analyzedAt: year + '-01-01' });
  }
  const index = loadIndex();
  saveDraft(game.id, { ...next, positions: [next.positions[0], null] });
  store.quota = store.used;
  const remove = vi.spyOn(store, 'removeItem');
  // The longer game ID makes this analysis slightly larger than any one old entry.
  expect(saveReview(game, next).stored).toBe(true);
  expect(remove.mock.calls.flat()).toEqual([KEYS.analysis('c'), KEYS.analysis('b'), KEYS.draft(game.id)].map((k) => STORAGE_PREFIX + k));
  expect(loadAnalysis('a')).not.toBeNull();
  expect(loadAnalysis(game.id)).toEqual(next);
  expect(loadIndex()).toMatchObject(index);
});

it('reports a blocked store without deleting cached analyses', async () => {
  const next = await analysis();
  saveJSON(KEYS.analysis('other'), { ...next, gameId: 'other' });
  vi.spyOn(store, 'setItem').mockImplementation(() => { throw new DOMException('Blocked', 'SecurityError'); });
  expect(saveReview(game, next).stored).toBe(false);
  expect(loadAnalysis('other')).not.toBeNull();
});

it.each(['QuotaExceededError', 'NS_ERROR_DOM_QUOTA_REACHED'])('reclaims the oldest analysis for tactics on %s without a banner', async (name) => {
  const next = await analysis();
  saveJSON(KEYS.analysis('a'), next);
  saveJSON(KEYS.analysis('b'), { ...next, analyzedAt: '2020-01-01' });
  saveJSON(KEYS.index, { b: { analyzedAt: '2020-01-01' } });
  store.quota = store.used;
  vi.spyOn(store, 'setItem').mockImplementationOnce(() => { throw new DOMException('Full', name); });
  expect(saveJSON('tactics:stats', { solved: 1 })).toBe(true);
  expect(store.getItem('zugzwang:tactics:stats')).toBe('{"solved":1}');
  expect(loadAnalysis('b')).toBeNull();
  expect(loadAnalysis('a')).not.toBeNull();
  expect(loadIndex().b).toBeDefined();
  expect(renderHook(useStorageFailure).result.current).toBe(false);
});

it('protects the previous analysis while saving a draft and warns only after space runs out', async () => {
  const next = await analysis();
  saveJSON(KEYS.analysis(game.id), { ...next, analyzedAt: '2020-01-01' });
  saveJSON(KEYS.analysis('other'), next);
  store.quota = store.used;
  saveDraft(game.id, { ...next, positions: [next.positions[0], null] });
  expect(loadDraft(game, fens)).not.toBeNull();
  expect(loadAnalysis('other')).toBeNull();
  expect(loadAnalysis(game.id)).not.toBeNull();
  store.quota = store.used;
  expect(saveJSON(KEYS.draft(game.id), next)).toBe(false);
  expect(loadAnalysis(game.id)).not.toBeNull();
  expect(renderHook(useStorageFailure).result.current).toBe(true);
});

it('does not reclaim from the browser when an unrelated injected store is full', async () => {
  saveJSON(KEYS.analysis(game.id), await analysis());
  const other = new QuotaStorage();
  other.quota = 0;
  expect(saveJSON('tactics:stats', {}, other)).toBe(false);
  expect(loadAnalysis(game.id)).not.toBeNull();
});

it('reports when the index needs the space occupied by the only raw analysis', async () => {
  const next = await analysis();
  store.quota = store.used + (STORAGE_PREFIX + KEYS.analysis(game.id)).length + JSON.stringify(next).length;
  expect(saveReview(game, next).stored).toBe(false);
  expect(loadIndex()[game.id]).toBeDefined();
  expect(loadAnalysis(game.id)).toBeNull();
});
