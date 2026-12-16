import { useEffect } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes, useParams } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as download from '../lib/download.ts';
import { expectHeadingOrder } from '../test/headings.ts';
import { AppShell } from './AppShell.tsx';

function Broken({ message }: { message: string }): never {
  throw new Error(message);
}

function visit(message: string) {
  return render(
    <MemoryRouter initialEntries={['/play']}>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="play" element={<Broken message={message} />} />
          <Route path="analysis" element={<p>Working route</p>} />
          <Route index element={<p>Home</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
    { onCaughtError: () => {} },
  );
}

const reload = vi.fn();
const fetchEntry = vi.fn<typeof fetch>();
const chunkError = 'Failed to fetch dynamically imported module: /play.js';
const entry = document.createElement('script');
entry.type = 'module';
entry.src = '/assets/index-current.js';
const newHtml = '<script type="module" crossorigin src="/assets/index-new.js"></script>';

beforeEach(() => {
  reload.mockClear();
  document.head.append(entry);
  fetchEntry.mockReset();
  vi.stubGlobal('fetch', fetchEntry);
  vi.stubGlobal('location', { reload });
  sessionStorage.clear();
});

afterEach(() => {
  cleanup();
  entry.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('keeps navigation and recovery actions available and resets on another route', () => {
  const save = vi.spyOn(download, 'downloadText').mockImplementation(() => {});
  localStorage.setItem('zugzwang:play:current', 'invalid');
  visit('Illegal move');
  expect(document.title).toBe('Não foi possível abrir esta página · Zugzwang');
  expect(reload).not.toHaveBeenCalled();
  const main = within(screen.getByRole('main'));
  expect(main.getByRole('link', { name: 'Voltar ao início' })).toHaveAttribute('href', '/');
  fireEvent.click(main.getByRole('button', { name: 'Exportar backup' }));
  expect(save).toHaveBeenCalledWith(expect.stringMatching(/\.json$/), expect.stringContaining('zugzwang:play:current'), 'application/json');
  fireEvent.click(main.getByRole('button', { name: 'Recarregar' }));
  expect(reload).toHaveBeenCalledOnce();
  expect(screen.getByRole('navigation', { name: 'Seções' })).toBeInTheDocument();
  const sidebar = within(screen.getByRole('navigation', { name: 'Navegação principal' }));
  fireEvent.click(sidebar.getByRole('link', { name: 'Análise' }));
  expect(screen.getByText('Working route')).toBeInTheDocument();
  expect(main.queryByRole('button', { name: 'Recarregar' })).toBeNull();
});

it('shows recovery immediately and keeps the shell when the entry script is unchanged', async () => {
  let respond!: (response: Response) => void;
  fetchEntry.mockReturnValue(new Promise((resolve) => { respond = resolve; }));
  visit(chunkError);
  expect(screen.getByRole('button', { name: 'Recarregar' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Exportar backup' })).toBeInTheDocument();
  expect(reload).not.toHaveBeenCalled();
  expect(fetchEntry).toHaveBeenCalledWith('/', { cache: 'no-store' });
  await act(async () => respond(new Response(entry.outerHTML)));
  expect(reload).not.toHaveBeenCalled();
  expect(screen.getByRole('navigation', { name: 'Seções' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Recarregar' })).toBeInTheDocument();
  expect(sessionStorage.length).toBe(0);
});

it.each([
  chunkError,
  'error loading dynamically imported module',
  'Importing a module script failed.',
])('reloads only once when a deploy changes the entry script after %s', async (message) => {
  fetchEntry.mockImplementation(async () => new Response(newHtml));
  const page = visit(message);
  expect(reload).not.toHaveBeenCalled();
  await waitFor(() => expect(reload).toHaveBeenCalledOnce());
  page.unmount();
  await act(async () => { visit(message); });
  expect(reload).toHaveBeenCalledOnce();
  expect(screen.getByRole('button', { name: 'Recarregar' })).toBeInTheDocument();
});

it('keeps recovery available when offline', async () => {
  fetchEntry.mockRejectedValue(new TypeError('Failed to fetch'));
  await act(async () => { visit(chunkError); });
  expect(fetchEntry).toHaveBeenCalledOnce();
  expect(reload).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Exportar backup' })).toBeInTheDocument();
});

it.each([
  [503, newHtml],
  [200, '<html>Maintenance</html>'],
] as const)('does not treat an error page (HTTP %i) as a new build', async (status, html) => {
  fetchEntry.mockResolvedValue(new Response(html, { status }));
  await act(async () => { visit(chunkError); });
  expect(reload).not.toHaveBeenCalled();
});

it('skips the automatic reload without a current entry script', async () => {
  entry.remove();
  fetchEntry.mockResolvedValue(new Response(newHtml));
  await act(async () => { visit(chunkError); });
  expect(reload).not.toHaveBeenCalled();
});

it('does not reload a working route if the deploy check finishes after navigation', async () => {
  fetchEntry.mockResolvedValue(new Response(newHtml));
  visit(chunkError);
  const sidebar = within(screen.getByRole('navigation', { name: 'Navegação principal' }));
  fireEvent.click(sidebar.getByRole('link', { name: 'Análise' }));
  expect(await screen.findByText('Working route')).toBeInTheDocument();
  expect(reload).not.toHaveBeenCalled();
});

it('skips the automatic reload if the guard cannot be saved', async () => {
  vi.stubGlobal('sessionStorage', null);
  fetchEntry.mockResolvedValue(new Response(newHtml));
  await act(async () => { visit(chunkError); });
  expect(reload).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Recarregar' })).toBeInTheDocument();
});

it('reports export errors without losing the recovery actions', () => {
  vi.spyOn(download, 'downloadText').mockImplementation(() => { throw new Error(); });
  visit('Illegal move');
  fireEvent.click(screen.getByRole('button', { name: 'Exportar backup' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível exportar os dados.');
  expect(screen.getByRole('button', { name: 'Recarregar' })).toBeInTheDocument();
});

it('preserves healthy route state when only the game id changes', () => {
  const mounted = vi.fn();
  function Game() {
    const { id } = useParams();
    useEffect(() => { mounted(); }, []);
    return <Link to="/review/game/2">Game {id}</Link>;
  }

  render(
    <MemoryRouter initialEntries={['/review/game/1']}>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="review/game/:id" element={<Game />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('link', { name: 'Game 1' }));
  expect(screen.getByText('Game 2')).toBeInTheDocument();
  expect(mounted).toHaveBeenCalledOnce();
});

it('titles the error screen as the page', () => {
  visit('Illegal move');
  expect(screen.getByRole('heading', { level: 1, name: 'Não foi possível abrir esta página' })).toBeInTheDocument();
  expectHeadingOrder();
});
