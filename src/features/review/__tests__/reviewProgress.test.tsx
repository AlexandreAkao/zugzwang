import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as engine from '../../../engine/index.ts';
import { saveGame } from '../../../lib/games.ts';
import { hashPgn } from '../analyze.ts';
import GameReviewView from '../GameReviewView.tsx';
import { parseGame } from '../pgn.ts';
import { deleteReview, loadAnalysis, loadDraft, loadIndex, loadSettings, saveDraft, sameSettings } from '../store.ts';
import { DEFAULT_SETTINGS } from '../types.ts';
import { fakeEngine } from './testUtils.ts';

const pgn = '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d3 d6 6. O-O O-O 7. Re1 a6 8. b4 Ba7 9. h3 h6 10. Be3 Bxe3 *';
const { fens } = parseGame(pgn);
function openGame(id: string) {
  return render(
    <MemoryRouter initialEntries={['/review/game/' + id]}>
      <Routes><Route path="/review/game/:id" element={<GameReviewView />} /></Routes>
    </MemoryRouter>,
  );
}

function fixture() {
  const game = saveGame({ pgn, white: 'Ana', black: 'Bia', source: 'pgn', playedAt: null, result: '*', playerColor: null });
  const searches: string[] = [];
  let hold = true;
  vi.spyOn(engine, 'createEngine').mockImplementation(() => {
    const e = fakeEngine();
    const analyze = e.analyze;
    e.analyze = async (fen, options) => {
      if (options?.depth !== 10) {
        if (hold && searches.length >= 2) {
          await new Promise<void>((resolve) => options?.signal?.addEventListener('abort', () => resolve(), { once: true }));
        } else {
          searches.push(fen);
        }
      }
      return analyze(fen, options);
    };
    return e;
  });
  return { game, searches, release: () => { hold = false; } };
}

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(navigator, 'hardwareConcurrency', 'get').mockReturnValue(4);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('progressive review', () => {
  it('keeps provisional results out of storage, saves on pause and resumes after remount', async () => {
    const { game, searches, release } = fixture();
    const view = openGame(game.id);
    expect(await screen.findByText(/Prévia da partida/)).toBeInTheDocument();
    expect(screen.getByText('Resumo')).toBeInTheDocument();
    expect(loadIndex()[game.id]).toBeUndefined();
    expect(loadAnalysis(game.id)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Pausar' }));
    const draft = loadDraft(game, fens)!;
    expect(draft.positions.filter(Boolean).map(p => p?.depth)).toEqual([14, 14]);
    expect(screen.getByRole('button', { name: 'Retomar análise' })).toBeInTheDocument();
    view.unmount();
    release();
    openGame(game.id);
    expect(await screen.findByText(/Análise do Stockfish concluída/)).toBeInTheDocument();
    expect(searches.sort()).toEqual([...fens].sort());
    expect(loadDraft(game, fens)).toBeNull();
    expect(loadIndex()[game.id].plies).toBe(fens.length - 1);
    expect(loadAnalysis(game.id)?.positions.map(p => p.fen)).toEqual(fens);
  });

  it('starts clean when settings change and persists the balanced preset', async () => {
    const { game, searches, release } = fixture();
    openGame(game.id);
    await screen.findByText(/Prévia da partida/);
    fireEvent.click(screen.getByRole('button', { name: 'Pausar' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Análise' }), { target: { value: 'd12' } });
    expect(loadSettings()).toEqual({ ...DEFAULT_SETTINGS, depth: 12 });
    expect(screen.queryByRole('button', { name: 'Retomar análise' })).toBeNull();
    release();
    searches.length = 0;
    fireEvent.click(screen.getByRole('button', { name: 'Analisar com Stockfish' }));
    await screen.findByText(/Análise do Stockfish concluída/);
    expect(searches.sort()).toEqual([...fens].sort());
    expect(loadAnalysis(game.id)?.positions.every(p => p.depth === 12)).toBe(true);
    expect(screen.getByRole('combobox', { name: 'Análise' })).toHaveValue('d12');
  });

  it('flushes on pagehide and rejects stale, mismatched and deleted drafts', async () => {
    const { game } = fixture();
    const view = openGame(game.id);
    await screen.findByText(/Prévia da partida/);
    window.dispatchEvent(new Event('pagehide'));
    const draft = loadDraft(game, fens)!;
    expect(draft.pgnHash).toBe(hashPgn(pgn));
    view.unmount();
    expect(loadDraft({ ...game, pgn: pgn + ' ' }, fens)).toBeNull();
    expect(loadDraft(game, [...fens].reverse())).toBeNull();
    expect(sameSettings(draft.settings, { ...DEFAULT_SETTINGS, multiPv: 3 })).toBe(false);
    expect(sameSettings(draft.settings, { ...DEFAULT_SETTINGS, movetimeMs: 300 })).toBe(false);
    saveDraft(game.id, { ...draft, positions: [] });
    expect(loadDraft(game, fens)).toBeNull();
    saveDraft(game.id, draft);
    deleteReview(game.id);
    expect(loadDraft(game, fens)).toBeNull();
  });
});
