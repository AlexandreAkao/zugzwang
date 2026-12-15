import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { saveGame } from '../../../lib/games.ts';
import { saveJSON } from '../../../lib/storage.ts';
import { loadDrillStates, recordDrillResult } from '../drills.ts';
import DrillsView from '../DrillsView.tsx';
import InsightsView from '../InsightsView.tsx';
import { KEYS } from '../store.ts';

vi.mock('../../../components/Board.tsx', () => ({
  Board: ({ onMove }: { onMove: (move: { from: string; to: string }) => void }) => (
    <button onClick={() => onMove({ from: 'e2', to: 'e4' })}>e4</button>
  ),
}));

beforeEach(() => localStorage.clear());
afterEach(cleanup);

function seed(count: number, varied = false) {
  const game = saveGame({ pgn: '1. d4 *', white: 'Eu', black: 'Ana', result: '*', playerColor: 'white', source: 'pgn', playedAt: null })!;
  const mistakes = Array.from({ length: count }, (_, i) => ({
    ply: i * 2 + 1, moveNumber: i + 1, color: 'white', san: 'd4', uci: 'd2d4', classification: 'mistake',
    phase: 'opening', motifs: ['hanging_piece'], piece: 'p', allowedMate: null, winLoss: 12, evalBefore: { type: 'cp', value: 0 },
    fenBefore: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    bestMove: 'e2e4', bestSan: 'e4', bestLineSan: ['e4'], goodMoves: ['e2e4'], missedMate: null,
  }));
  if (varied) {
    mistakes[1].phase = 'endgame';
    mistakes[1].motifs.push('material_loss');
    mistakes[2].motifs = ['material_loss'];
    Object.assign(mistakes[3], { phase: 'middlegame', motifs: ['missed_tactic'], classification: 'inaccuracy' });
  }
  saveJSON(KEYS.index, {
    [game.id]: { mistakes, counts: {}, phaseMoves: { white: { opening: 2, middlegame: 1, endgame: 1 } }, accuracy: {} },
  });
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

it.each([
  ['motif=hanging_piece', 'Pendurou peça', 2],
  ['phase=endgame&motif=bogus', 'Final', 1],
  ['motif=material_loss&phase=opening', 'Perdeu material · Abertura', 1],
])('filters the queue and stats for %s and resets both when cleared', (query, label, count) => {
  seed(4, true);
  render(<MemoryRouter initialEntries={['/review/train?' + query]}><DrillsView /></MemoryRouter>);
  expect(screen.getByText(label)).toBeInTheDocument();
  expect(screen.getByText('0/' + count)).toBeInTheDocument();
  expect(screen.getByText(new RegExp('Faltam ' + count + ' exercício'))).toBeInTheDocument();
  fireEvent.click(screen.getByRole('link', { name: 'Limpar filtros' }));
  expect(screen.getByText('0/3')).toBeInTheDocument();
  expect(screen.getByText(/Faltam 3 exercícios/)).toBeInTheDocument();
});

it('ignores unknown keys including inherited properties', () => {
  seed(4, true);
  render(<MemoryRouter initialEntries={['/review/train?motif=constructor&phase=unknown']}><DrillsView /></MemoryRouter>);
  expect(screen.queryByText('Limpar filtros')).toBeNull();
  expect(screen.getByText('0/3')).toBeInTheDocument();
});

it('shows an empty filter result and a way back', () => {
  seed(1);
  render(<MemoryRouter initialEntries={['/review/train?phase=endgame']}><DrillsView /></MemoryRouter>);
  expect(screen.getByText('Nenhum exercício corresponde aos filtros.')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Limpar filtros' })).toHaveAttribute('href', '/review/train');
});

it('links phases and motifs to personal drills, keeping tactics even without matching drills', () => {
  seed(4, true);
  render(<MemoryRouter><InsightsView /></MemoryRouter>);
  const links = screen.getAllByRole('link', { name: /Refazer/ });
  expect(links.map((a) => a.getAttribute('href')).sort()).toEqual([
    '/review/train?motif=hanging_piece', '/review/train?motif=material_loss',
    '/review/train?phase=endgame', '/review/train?phase=opening',
  ]);
  expect(screen.getAllByText('Refazer meus 2 erros deste tipo')).toHaveLength(3);
  expect(screen.getByText('Refazer meu erro deste tipo')).toHaveAttribute('href', '/review/train?phase=endgame');
  expect(document.querySelector('a[href="/tactics?theme=hangingPiece"]')).toBeInTheDocument();
  expect(document.querySelector('a[href="/tactics?theme=fork"]')).toBeInTheDocument();
});

it('shares the daily limit across filters and leaves unrelated review dates out', () => {
  seed(4, true);
  for (let i = 0; i < 10; i++) recordDrillResult('other:' + i, true);
  render(<MemoryRouter initialEntries={['/review/train?phase=endgame']}><DrillsView /></MemoryRouter>);
  expect(screen.getByText(/1 exercício novo para os próximos dias/)).toBeInTheDocument();
  expect(screen.queryByText(/Próxima revisão/)).toBeNull();
});

it('cannot introduce an eleventh drill by skipping and switching filters', () => {
  seed(14, true);
  const view = render(<MemoryRouter initialEntries={['/review/train?phase=opening']}><DrillsView /></MemoryRouter>);
  for (let i = 0; i < 10; i++) fireEvent.click(screen.getByRole('button', { name: 'Pular' }));
  view.unmount();
  render(<MemoryRouter initialEntries={['/review/train?phase=endgame']}><DrillsView /></MemoryRouter>);
  expect(screen.getByText(/1 exercício novo para os próximos dias/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('link', { name: 'Limpar filtros' }));
  expect(screen.getByText('Faltam 10 exercícios nesta sessão.')).toBeInTheDocument();
  expect(Object.values(loadDrillStates()).every((s) => s.attempts === 0)).toBe(true);
});
