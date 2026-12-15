import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as engine from '../../../engine/index.ts';
import { saveGame } from '../../../lib/games.ts';
import { paths } from '../../../lib/paths.ts';
import { hashPgn } from '../analyze.ts';
import GameReviewView from '../GameReviewView.tsx';
import { parseGame } from '../pgn.ts';
import { deleteReview, loadAnalysis, loadDraft, loadIndex, loadSettings, saveDraft, sameSettings } from '../store.ts';
import { DEFAULT_SETTINGS } from '../types.ts';
import { fakeEngine, SCHOLAR_PGN } from './testUtils.ts';

const pgn = '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d3 d6 6. O-O O-O 7. Re1 a6 8. b4 Ba7 9. h3 h6 10. Be3 Bxe3 *';
const { fens } = parseGame(pgn);
function openGame(id: string, ply?: number) {
  return render(
    <MemoryRouter initialEntries={[paths.reviewGame(id, ply)]}>
      <Routes><Route path="/review/game/:id" element={<GameReviewView />} /></Routes>
    </MemoryRouter>,
  );
}

function fixture() {
  const game = saveGame({ pgn, white: 'Ana', black: 'Bia', source: 'pgn', playedAt: null, result: '*', playerColor: null })!;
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
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  vi.spyOn(navigator, 'hardwareConcurrency', 'get').mockReturnValue(4);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('progressive review', () => {
  it('titles a review even when the saved PGN is unreadable', () => {
    const game = saveGame({
      pgn: '1. e5 *', white: 'Ana', black: 'Bia', source: 'pgn', playedAt: null, result: '*', playerColor: null,
    })!;
    openGame(game.id);
    expect(screen.getByText('Não foi possível ler o PGN desta partida.')).toBeInTheDocument();
    expect(document.title).toBe('Não foi possível ler o PGN desta partida. · Zugzwang');
  });

  it('plays the displayed move once per navigation, independent of Stockfish progress', async () => {
    vi.spyOn(engine, 'createEngine').mockImplementation(() => fakeEngine());
    const game = saveGame({
      pgn: '1. e4 d5 2. exd5 Qxd5 3. Bb5+ Qxb5 4. Qe2 Qxe2+ *',
      white: 'Ana', black: 'Bia', source: 'pgn', playedAt: null, result: '*', playerColor: null,
    })!;
    const play = vi.mocked(HTMLMediaElement.prototype.play);
    openGame(game.id, 2);
    expect(document.title).toBe('Ana × Bia · Zugzwang');
    expect(play).not.toHaveBeenCalled();

    fireEvent.keyDown(window, { key: 'ArrowRight' }); // exd5, before the analysis finishes
    expect(play).toHaveBeenCalledTimes(1);
    expect(play.mock.contexts[0]).toHaveAttribute('src', '/sounds/felt/capture.wav');
    await screen.findByText(/Análise do Stockfish concluída/);
    expect(play).toHaveBeenCalledTimes(1);

    const e4 = screen.getByRole('button', { name: /^e4/ });
    fireEvent.click(e4);
    fireEvent.click(e4);
    fireEvent.keyDown(window, { key: 'f' });
    const graph = screen.getByRole('slider');
    vi.spyOn(graph, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 800, 100));
    fireEvent.click(graph, { clientX: 500 }); // Bb5+
    fireEvent.keyDown(window, { key: 'End' }); // Qxe2+
    fireEvent.click(screen.getByRole('button', { name: 'Próximo lance' })); // already at the end
    fireEvent.click(screen.getByRole('button', { name: 'Lance anterior' })); // Qe2
    fireEvent.click(screen.getByRole('button', { name: 'Próximo lance' })); // Qxe2+
    fireEvent.keyDown(window, { key: 'Home' });
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(play.mock.contexts.map((audio) => (audio as HTMLAudioElement).getAttribute('src'))).toEqual([
      '/sounds/felt/capture.wav',
      '/sounds/felt/move.wav',
      '/sounds/felt/check.wav',
      '/sounds/felt/capture-check.wav',
      '/sounds/felt/move.wav',
      '/sounds/felt/capture-check.wav',
    ]);
  });

  it('sounds mistake jumps and follows the visible position in the before view', async () => {
    const { fens } = parseGame(SCHOLAR_PGN);
    vi.spyOn(engine, 'createEngine').mockImplementation(() => fakeEngine({
      [fens[5]]: { score: { type: 'cp', value: 10 }, pv: ['g7g6'] },
      [fens[6]]: { score: { type: 'mate', value: 1 }, pv: ['h5f7'] },
    }));
    const game = saveGame({
      pgn: SCHOLAR_PGN, white: 'Alice', black: 'Bob', source: 'pgn', playedAt: null, result: '1-0', playerColor: 'black',
    })!;
    const play = vi.mocked(HTMLMediaElement.prototype.play);
    openGame(game.id);
    await screen.findByText(/Análise do Stockfish concluída/);
    fireEvent.click(screen.getByRole('button', { name: /Próximo erro/ })); // Nf6
    expect(play).toHaveBeenCalledTimes(1);
    expect(play.mock.contexts[0]).toHaveAttribute('src', '/sounds/felt/move.wav');
    fireEvent.click(screen.getByRole('button', { name: 'Ver posição antes do lance' }));
    expect(play).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(window, { key: 'ArrowRight' }); // Qxf7#, a best move: the before view does not apply
    expect(play).toHaveBeenCalledTimes(2);
    expect(play.mock.contexts[1]).toHaveAttribute('src', '/sounds/felt/capture-check.wav');
  });

  it('navigates players and clocks with the arrows and scrolls only the move list', async () => {
    vi.spyOn(engine, 'createEngine').mockImplementation(() => fakeEngine());
    const game = saveGame({
      pgn: '[TimeControl "180+2"]\n[WhiteElo "692"]\n\n1. e4 { [%clk 0:02:57] } e5 { [%clk 0:02:54] } *',
      white: 'Ana', black: 'Bia', source: 'pgn', playedAt: null, result: '*', playerColor: 'white',
    })!;
    openGame(game.id);
    await screen.findByText(/Análise do Stockfish concluída/);
    const white = screen.getByRole('group', { name: 'Brancas' });
    const black = screen.getByRole('group', { name: 'Pretas' });
    expect(within(white).getByText('Ana')).toBeInTheDocument();
    expect(within(white).getByText('(692)')).toBeInTheDocument();
    expect(within(black).getByText('Bia')).toBeInTheDocument();
    expect(black.compareDocumentPosition(white) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(white).getByText('3:00')).toBeInTheDocument();

    const move = screen.getByRole('button', { name: /^e4/ });
    const list = move.closest('ol')!;
    Object.defineProperty(list, 'clientHeight', { value: 40 });
    vi.spyOn(list, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 100, 150, 40));
    vi.spyOn(move, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 130, 50, 20));
    const scrollIntoView = vi.fn();
    Object.defineProperty(move, 'scrollIntoView', { value: scrollIntoView });
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(move).toHaveAttribute('aria-current', 'step');
    expect(list.scrollTop).toBe(10);
    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(within(white).getByText('2:57')).toBeInTheDocument();
    expect(within(black).getByText('3:00')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(within(black).getByText('2:54')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(within(black).getByText('3:00')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'f' });
    const flippedWhite = screen.getByRole('group', { name: 'Brancas' });
    const flippedBlack = screen.getByRole('group', { name: 'Pretas' });
    expect(flippedWhite.compareDocumentPosition(flippedBlack) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(flippedWhite).getByText('2:57')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Home' });
    expect(list.scrollTop).toBe(0);
    expect(within(flippedWhite).getByText('3:00')).toBeInTheDocument();
  });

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
