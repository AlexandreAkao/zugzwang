import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as engine from '../../../engine/index.ts';
import { deleteGame, listGames, saveGame } from '../../../lib/games.ts';
import { paths } from '../../../lib/paths.ts';
import { runMigrations } from '../../../migrations.ts';
import { buildPuzzles, drillStats, introduceDrill, loadDrillStates, puzzleId, recordDrillResult } from '../drills.ts';
import GameReviewView from '../GameReviewView.tsx';
import { buildGameReview, terminalPosition } from '../analyze.ts';
import { deleteReviews, loadIndex, syncIndexEntry } from '../store.ts';
import { DEFAULT_SETTINGS } from '../types.ts';
import { fakeEngine, fensOf, seedMistakes } from './testUtils.ts';

// Long enough, with spare workers, for the quick preview to come before the full analysis.
const PGN = '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d3 d6 6. O-O O-O 7. Re1 a6 8. b4 Ba7 9. h3 h6 10. Be3 Bxe3 *';
const TODAY = new Date(2026, 11, 26, 10);

const setRaw = (key: string, value: unknown) => localStorage.setItem(`zugzwang:${key}`, JSON.stringify(value));
const reviewKeys = () => Object.keys(localStorage).filter((k) => /^zugzwang:review:(analysis|draft):/.test(k)).sort();
const drillsToday = () => drillStats(buildPuzzles(listGames(), loadIndex()), loadDrillStates(), TODAY).due;

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(navigator, 'hardwareConcurrency', 'get').mockReturnValue(4);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('deleting games', () => {
  it('frees the day\'s drill slots, so games imported again have drills today', () => {
    const old = seedMistakes(10);
    for (const p of buildPuzzles([old], loadIndex())) introduceDrill(p.id, TODAY);
    deleteReviews([old.id]);
    deleteGame(old.id);

    seedMistakes(10);
    expect(drillsToday()).toBe(10);
  });

  it('keeps the drills of the other games, even when one id starts with the other', () => {
    recordDrillResult(puzzleId('g1', 21), true, TODAY);
    recordDrillResult(puzzleId('g10', 21), true, TODAY);
    deleteReviews(['g1']);
    expect(Object.keys(loadDrillStates())).toEqual(['g10:21']);
  });
});

describe('a game deleted while its review is open', () => {
  /** The review page with an engine that answers the full-depth searches only after `release`. */
  function openWithHeldEngine() {
    const game = saveGame({ pgn: PGN, white: 'Ana', black: 'Bia', source: 'pgn', playedAt: null, result: '*', playerColor: 'white' })!;
    let release = () => {};
    const held = new Promise<void>((resolve) => { release = resolve; });
    let answered = 0;
    vi.spyOn(engine, 'createEngine').mockImplementation(() => {
      const e = fakeEngine();
      const analyze = e.analyze;
      e.analyze = async (fen, options) => {
        if (options?.depth !== 10 && ++answered > 2) await held;
        return analyze(fen, options);
      };
      return e;
    });
    render(
      <MemoryRouter initialEntries={[paths.reviewGame(game.id)]}>
        <Routes><Route path="/review/game/:id" element={<GameReviewView />} /></Routes>
      </MemoryRouter>,
    );
    // What another tab's "delete" leaves behind: no game, no review.
    const deleteElsewhere = () => {
      deleteReviews([game.id]);
      deleteGame(game.id);
    };
    return { deleteElsewhere, release: () => release() };
  }

  it('is not written back when the analysis finishes, nor reported as a full storage', async () => {
    const { deleteElsewhere, release } = openWithHeldEngine();
    await screen.findByText(/Prévia da partida/);
    deleteElsewhere();
    release();
    await screen.findByText(/Análise do Stockfish concluída/);
    expect(reviewKeys()).toEqual([]);
    expect(loadIndex()).toEqual({});
    expect(screen.queryByText(/armazenamento/i)).toBeNull();
  });

  it('leaves no draft when the page closes', async () => {
    const { deleteElsewhere } = openWithHeldEngine();
    await screen.findByText(/Prévia da partida/);
    deleteElsewhere();
    window.dispatchEvent(new Event('pagehide'));
    expect(reviewKeys()).toEqual([]);
  });
});

it('does not index an open review of a deleted game when the opening book loads', () => {
  const positions = fensOf(['e4']).map((fen) => terminalPosition(fen, 'draw'));
  syncIndexEntry(buildGameReview('gone', '1. e4 *', positions, DEFAULT_SETTINGS, '2026-12-26T10:00:00.000Z'));
  expect(loadIndex()).toEqual({});
});

describe('leftovers from games deleted before this version', () => {
  function seedLeftovers() {
    const kept = seedMistakes(1);
    setRaw(`review:analysis:${kept.id}`, { version: 1 });
    setRaw('review:analysis:gone', { version: 1 });
    setRaw('review:draft:gone', { version: 1 });
    setRaw('review:index', { ...loadIndex(), gone: loadIndex()[kept.id] });
    recordDrillResult(puzzleId(kept.id, 21), true, TODAY);
    recordDrillResult(puzzleId('gone', 21), true, TODAY);
    return kept;
  }

  it('are removed once at startup, and the saved games keep theirs', () => {
    const kept = seedLeftovers();
    runMigrations(localStorage);
    expect(reviewKeys()).toEqual([`zugzwang:review:analysis:${kept.id}`]);
    expect(Object.keys(loadIndex())).toEqual([kept.id]);
    expect(Object.keys(loadDrillStates())).toEqual([puzzleId(kept.id, 21)]);
  });

  it.each([
    ['unreadable', '[{"id":'],
    ['not a list', '{}'],
    ['missing', null],
  ])('stay when the game list is %s', (_case, raw) => {
    seedLeftovers();
    if (raw === null) localStorage.removeItem('zugzwang:games');
    else localStorage.setItem('zugzwang:games', raw);
    runMigrations(localStorage);
    expect(reviewKeys()).toHaveLength(3);
    expect(Object.keys(loadIndex())).toContain('gone');
    expect(Object.keys(loadDrillStates())).toHaveLength(2);
  });
});
