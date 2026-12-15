import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { loadDrillStates, recordDrillResult } from '../drills.ts';
import DrillsView from '../DrillsView.tsx';
import InsightsView from '../InsightsView.tsx';
import { seedMistakes } from './testUtils.ts';

vi.mock('../../../components/Board.tsx', () => ({
  Board: ({ onMove }: { onMove: (move: { from: string; to: string }) => void }) => (
    <button onClick={() => onMove({ from: 'e2', to: 'e4' })}>e4</button>
  ),
}));

beforeEach(() => localStorage.clear());
afterEach(cleanup);

it('shows the number of new drills held for later days', () => {
  seedMistakes(13);
  render(<MemoryRouter><DrillsView /></MemoryRouter>);
  expect(screen.getByText(/3 exercícios novos para os próximos dias/)).toBeInTheDocument();
  expect(screen.getByText('Faltam 10 exercícios nesta sessão.')).toBeInTheDocument();
});

it('records a hinted solution without a promotion', () => {
  seedMistakes(1);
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
  seedMistakes(4, true);
  render(<MemoryRouter initialEntries={['/review/train?' + query]}><DrillsView /></MemoryRouter>);
  expect(screen.getByText(label)).toBeInTheDocument();
  expect(screen.getByText('0/' + count)).toBeInTheDocument();
  expect(screen.getByText(new RegExp('Faltam ' + count + ' exercício'))).toBeInTheDocument();
  fireEvent.click(screen.getByRole('link', { name: 'Limpar filtros' }));
  expect(screen.getByText('0/3')).toBeInTheDocument();
  expect(screen.getByText(/Faltam 3 exercícios/)).toBeInTheDocument();
});

it('ignores unknown keys including inherited properties', () => {
  seedMistakes(4, true);
  render(<MemoryRouter initialEntries={['/review/train?motif=constructor&phase=unknown']}><DrillsView /></MemoryRouter>);
  expect(screen.queryByText('Limpar filtros')).toBeNull();
  expect(screen.getByText('0/3')).toBeInTheDocument();
});

it('shows an empty filter result and a way back', () => {
  seedMistakes(1);
  render(<MemoryRouter initialEntries={['/review/train?phase=endgame']}><DrillsView /></MemoryRouter>);
  expect(screen.getByText('Nenhum exercício corresponde aos filtros.')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Limpar filtros' })).toHaveAttribute('href', '/review/train');
});

it('links phases and motifs to personal drills, keeping tactics even without matching drills', () => {
  seedMistakes(4, true);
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
  seedMistakes(4, true);
  for (let i = 0; i < 10; i++) recordDrillResult('other:' + i, true);
  render(<MemoryRouter initialEntries={['/review/train?phase=endgame']}><DrillsView /></MemoryRouter>);
  expect(screen.getByText(/1 exercício novo para os próximos dias/)).toBeInTheDocument();
  expect(screen.queryByText(/Próxima revisão/)).toBeNull();
});

it('cannot introduce an eleventh drill by skipping and switching filters', () => {
  seedMistakes(14, true);
  const view = render(<MemoryRouter initialEntries={['/review/train?phase=opening']}><DrillsView /></MemoryRouter>);
  for (let i = 0; i < 10; i++) fireEvent.click(screen.getByRole('button', { name: 'Pular' }));
  view.unmount();
  render(<MemoryRouter initialEntries={['/review/train?phase=endgame']}><DrillsView /></MemoryRouter>);
  expect(screen.getByText(/1 exercício novo para os próximos dias/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('link', { name: 'Limpar filtros' }));
  expect(screen.getByText('Faltam 10 exercícios nesta sessão.')).toBeInTheDocument();
  expect(Object.values(loadDrillStates()).every((s) => s.attempts === 0)).toBe(true);
});
