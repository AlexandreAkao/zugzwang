import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfirmHost } from '../../../components/ui/index.ts';
import { setLocale } from '../../../i18n/index.ts';
import { getOpening } from '../data/index.ts';
import { getLines } from '../model/lines.ts';
import { loadProgress, recordLineResult } from '../progressStore.ts';
import OpeningsPage from '../OpeningsPage.tsx';

// The real board needs drag events; this stand-in exposes the latest onMove so tests can play moves.
const board = vi.hoisted(() => ({ onMove: null as null | ((move: { from: string; to: string }) => boolean) }));
vi.mock('../../../components/Board.tsx', () => ({
  Board: (props: { fen: string; onMove?: (move: { from: string; to: string }) => boolean }) => {
    board.onMove = props.onMove ?? null;
    return <div data-testid="board" data-fen={props.fen} />;
  },
}));
vi.mock('../../../engine/index.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../engine/index.ts')>()),
  getEngine: () => ({ analyze: async () => ({ lines: [{ score: { type: 'cp', value: 25 } }] }) }),
}));

// Portuguese that must never show up in English mode (accents and common words).
const PORTUGUESE = /[ãõçáíóúâêô]|\b(?:de|da|das|dos|não|com|para|uma|lance|lances|linha|linhas|abertura|aberturas|brancas|pretas|treinar|estudar|revisar|variação|oponente)\b/i;

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/openings/*" element={<OpeningsPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

function expectNoPortuguese() {
  const text = document.body.textContent ?? '';
  expect(text.match(PORTUGUESE)?.[0] ?? null).toBeNull();
}

describe('openings UI in English', () => {
  it('shows the catalog in English and searches "Caro-Kann Advance"', () => {
    setLocale('en');
    renderAt('/openings');
    expect(screen.getByRole('heading', { name: 'Openings and Defenses' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Openings with White' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Defenses with Black' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'White' })).toBeInTheDocument();
    expectNoPortuguese();

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search openings' }), { target: { value: 'Caro-Kann Advance' } });
    expect(screen.getByRole('heading', { name: 'Caro-Kann Defense' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Italian Game' })).not.toBeInTheDocument();

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search openings' }), { target: { value: 'xyz' } });
    expect(screen.getByText('No openings found for “xyz”.')).toBeInTheDocument();
  });

  it('shows a course detail in English', () => {
    setLocale('en');
    renderAt('/openings/caro-kann');
    expect(screen.getByRole('heading', { name: 'Caro-Kann Defense' })).toBeInTheDocument();
    expect(screen.getByText('Key ideas')).toBeInTheDocument();
    expect(screen.getByText('How White can attack')).toBeInTheDocument();
    expect(screen.getByText('Advance (3.e5)')).toBeInTheDocument();
    expect(screen.getByText('The ♘d6 mate (watch out!)')).toBeInTheDocument();
    expectNoPortuguese();
  });

  it('studies a line in English', () => {
    setLocale('en');
    renderAt('/openings/caro-kann/study');
    expect(screen.getByRole('heading', { name: 'Study: Caro-Kann Defense' })).toBeInTheDocument();
    expect(screen.getByText('Starting position. Step forward to begin.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Forward' }));
    fireEvent.click(screen.getByRole('button', { name: 'Forward' }));
    expect(screen.getByText('The Caro-Kann: prepares ...d5 with support from the c-pawn.')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(screen.getByRole('button', { name: 'c6' })).toHaveClass('text-fg-muted');
    expectNoPortuguese();
  });

  it('trains a specific opponent variation and sends a wrong move back', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    setLocale('en');
    renderAt(`/openings/caro-kann/train?variation=${encodeURIComponent('e4 c6 d4 d5 e5')}`);
    expect(screen.getByText('How will White play?')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: "Opponent's variation" })).toHaveValue('e4 c6 d4 d5 e5');
    expect(screen.getByText('2 lines selected')).toBeInTheDocument();
    expect(screen.getByText(/If you miss, the board goes back and you try again; Hint and Show solution help when you ask\./)).toBeInTheDocument();
    expectNoPortuguese();

    fireEvent.click(screen.getByRole('button', { name: 'Start training' }));
    expect(play).not.toHaveBeenCalled();
    expect(await screen.findByText('Opponent played 1.e4.', {}, { timeout: 3000 })).toBeInTheDocument();
    expect(play).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Play the repertoire move as Black.')).toBeInTheDocument();

    let accepted = true;
    act(() => {
      accepted = board.onMove!({ from: 'e7', to: 'e5' });
    });
    expect(accepted).toBe(false);
    expect(play).toHaveBeenCalledTimes(1);
    expect(screen.getByText("1...e5 isn't the repertoire move.")).toBeInTheDocument();
    expect(
      await screen.findByText('Stockfish, from your point of view: your move -0.25, the repertoire move -0.25. Try another move.'),
    ).toBeInTheDocument();
    expectNoPortuguese();
  });

  it('shows the empty review queue and a missing opening in English', () => {
    setLocale('en');
    const queue = renderAt('/openings/review');
    expect(screen.getByRole('heading', { level: 1, name: 'Due for review today' })).toBeInTheDocument();
    expect(screen.getByText('No lines due today.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Pick an opening to train' })).toHaveAttribute('href', '/openings');
    expectNoPortuguese();
    queue.unmount();

    renderAt('/openings/xyz/train');
    expect(screen.getByRole('heading', { level: 1, name: 'Opening not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See all openings' })).toHaveAttribute('href', '/openings');
    expectNoPortuguese();
  });

  it('switches an open page between languages without reloading', () => {
    renderAt('/openings');
    expect(screen.getByRole('heading', { name: 'Aberturas e Defesas' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Defesa Caro-Kann' })).toBeInTheDocument();
    expect(screen.getByText('Caro-Kann Defense · B10–B19')).toBeInTheDocument();
    act(() => setLocale('en'));
    expect(screen.getByRole('heading', { name: 'Openings and Defenses' })).toBeInTheDocument();
    expect(screen.getByText('B10–B19')).toBeInTheDocument();
    act(() => setLocale('pt-BR'));
    expect(screen.getByRole('heading', { name: 'Defesa Caro-Kann' })).toBeInTheDocument();
  });
});

describe('opening detail: reset progress', () => {
  it('clears the progress of that opening only, after confirmation', async () => {
    setLocale('pt-BR');
    const caroKann = getLines(getOpening('caro-kann')!).map((l) => l.id);
    const [italianLine] = getLines(getOpening('italian')!).map((l) => l.id);
    for (const id of [...caroKann, italianLine]) recordLineResult(id, 0);
    render(
      <MemoryRouter initialEntries={['/openings/caro-kann']}>
        <Routes>
          <Route path="/openings/*" element={<OpeningsPage />} />
        </Routes>
        <ConfirmHost />
      </MemoryRouter>,
    );
    expect(screen.getByText(`${caroKann.length}/${caroKann.length}`)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Zerar progresso' }));
    const dialog = await screen.findByRole('dialog', { name: 'Zerar progresso' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Zerar progresso' }));

    expect(await screen.findByText(`0/${caroKann.length}`)).toBeInTheDocument();
    const progress = loadProgress();
    for (const id of caroKann) expect(progress[id]).toBeUndefined();
    expect(progress[italianLine]).toBeDefined();
  });
});
