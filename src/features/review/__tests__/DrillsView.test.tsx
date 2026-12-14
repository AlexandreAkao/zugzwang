import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { saveGame } from '../../../lib/games.ts';
import { saveJSON } from '../../../lib/storage.ts';
import { loadDrillStates } from '../drills.ts';
import DrillsView from '../DrillsView.tsx';
import { KEYS } from '../store.ts';

vi.mock('../../../components/Board.tsx', () => ({
  Board: ({ onMove }: { onMove: (move: { from: string; to: string }) => void }) => (
    <button onClick={() => onMove({ from: 'e2', to: 'e4' })}>e4</button>
  ),
}));

beforeEach(() => localStorage.clear());
afterEach(cleanup);

function seed(count: number) {
  const game = saveGame({ pgn: '1. d4 *', white: 'Eu', black: 'Ana', result: '*', playerColor: 'white', source: 'pgn', playedAt: null });
  const mistakes = Array.from({ length: count }, (_, i) => ({
    ply: i * 2 + 1, moveNumber: i + 1, color: 'white', san: 'd4', uci: 'd2d4', classification: 'mistake',
    phase: 'opening', motifs: ['hanging_piece'], winLoss: 12, evalBefore: { type: 'cp', value: 0 },
    fenBefore: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    bestMove: 'e2e4', bestSan: 'e4', bestLineSan: ['e4'], goodMoves: ['e2e4'], missedMate: null,
  }));
  saveJSON(KEYS.index, { [game.id]: { mistakes } });
}

it('shows the number of new drills held for later days', () => {
  seed(13);
  render(<MemoryRouter><DrillsView /></MemoryRouter>);
  expect(screen.getByText(/3 exercícios novos para os próximos dias/)).toBeInTheDocument();
  expect(screen.getByText('Faltam 10 exercícios nesta sessão.')).toBeInTheDocument();
});

it('records a hinted solution without a promotion', () => {
  seed(1);
  render(<MemoryRouter><DrillsView /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: /Dica/ }));
  fireEvent.click(screen.getByRole('button', { name: 'e4' }));
  expect(Object.values(loadDrillStates())[0]).toMatchObject({ box: 0, successes: 1, attempts: 1 });
});
