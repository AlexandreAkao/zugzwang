import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import App from './App.tsx';

vi.mock('./components/Board.tsx', () => ({ Board: () => null }));

afterEach(cleanup);

function visit(path: string) {
  return render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);
}

it('updates the tab title on language and route changes without stealing focus', async () => {
  const previous = document.title;
  const { unmount } = visit('/openings');
  await screen.findByRole('heading', { name: 'Aberturas e Defesas' });
  // A lazy page's heading is in the DOM a task before its title effect runs, so wait for both.
  await waitFor(() => expect(document.title).toBe('Aberturas e Defesas · Zugzwang'));
  fireEvent.click(screen.getByRole('button', { name: 'English' }));
  expect(document.title).toBe('Openings and Defenses · Zugzwang');
  const sidebar = within(screen.getByRole('complementary'));
  const today = sidebar.getByRole('link', { name: 'Today' });
  today.focus();
  fireEvent.click(today);
  await screen.findByRole('heading', { level: 1, name: 'Today' });
  expect(today).toHaveFocus();
  await waitFor(() => expect(document.title).toBe('Today · Zugzwang'));
  unmount();
  expect(document.title).toBe(previous);
});

it('turns an unknown address into a page-level empty state', async () => {
  visit('/nada-aqui');
  const heading = await screen.findByRole('heading', { level: 1, name: 'Página não encontrada' });
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  const emptyState = heading.closest('.border-dashed') as HTMLElement;
  expect(emptyState).not.toBeNull();
  expect(within(emptyState).getByText('O endereço pode estar errado ou a página foi removida.')).toBeInTheDocument();
  expect(within(emptyState).getByRole('link', { name: 'Voltar ao início' })).toHaveAttribute('href', '/');
  await waitFor(() => expect(document.title).toBe('Página não encontrada · Zugzwang'));
});

it.each([
  ['/unknown', 'Página não encontrada'],
  ['/openings/unknown', 'Abertura não encontrada'],
  ['/openings/italian/study', 'Estudar: Abertura Italiana'],
  ['/openings/italian/train', 'Treinar: Abertura Italiana'],
  ['/review/game/unknown', 'Partida não encontrada.'],
  ['/review/import', 'Importar partidas'],
  ['/review/mistakes', 'Onde estou errando'],
])('gives %s its own tab title', async (path, title) => {
  visit(path);
  await waitFor(() => expect(document.title).toBe(`${title} · Zugzwang`));
});
