import { useEffect } from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes, useParams } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as download from '../lib/download.ts';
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

beforeEach(() => {
  reload.mockClear();
  vi.stubGlobal('location', { reload });
  sessionStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('keeps navigation and recovery actions available and resets on another route', () => {
  const save = vi.spyOn(download, 'downloadText').mockImplementation(() => {});
  localStorage.setItem('zugzwang:play:current', 'invalid');
  visit('Illegal move');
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

it.each([
  'Failed to fetch dynamically imported module: /play.js',
  'error loading dynamically imported module',
  'Importing a module script failed.',
])(
  'automatically reloads only once for %s',
  (message) => {
    visit(message).unmount();
    expect(reload).toHaveBeenCalledOnce();
    visit(message);
    expect(reload).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Recarregar' })).toBeInTheDocument();
  },
);

it('skips the automatic reload if the guard cannot be saved', () => {
  vi.stubGlobal('sessionStorage', null);
  visit('Failed to fetch dynamically imported module');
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
