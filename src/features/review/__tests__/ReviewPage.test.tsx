import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { setLocale } from '../../../i18n/index.ts';
import { saveGame } from '../../../lib/games.ts';
import { expectHeadingOrder } from '../../../test/headings.ts';
import ReviewPage from '../ReviewPage.tsx';
import { seedMistakes } from './testUtils.ts';

vi.mock('../../../components/Board.tsx', () => ({ Board: () => null }));

beforeEach(() => localStorage.clear());
afterEach(cleanup);

function visit(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/review/*" element={<ReviewPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

/** The links of the page header: after the level-1 heading and before the tabs, in document order. */
function headerLinks(): HTMLElement[] {
  const heading = screen.getByRole('heading', { level: 1 });
  const tabs = screen.getByRole('navigation', { name: /^(Partidas|Games)$/ });
  const after = (a: Node, b: Node) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  return screen.getAllByRole('link').filter((link) => after(heading, link) && after(link, tabs));
}

/** The one header link named `name`. */
function headerLink(name: string): HTMLElement {
  const links = headerLinks().filter((link) => link.textContent === name);
  expect(links).toHaveLength(1);
  return links[0];
}

it('keeps one header and the clicked tab focused', () => {
  visit('/review');
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Partidas');
  const tabs = within(screen.getByRole('navigation', { name: 'Partidas' }));
  expect(tabs.getAllByRole('link').map((a) => a.textContent)).toEqual([
    'Minhas partidas',
    'Importar',
    'Onde estou errando',
    'Treinar meus erros',
  ]);
  const drills = tabs.getByRole('link', { name: 'Treinar meus erros' });
  drills.focus();
  fireEvent.click(drills);
  expect(drills).toHaveFocus();
  expect(drills).toHaveAttribute('aria-current', 'page');
  expect(document.title).toBe('Treinar meus erros · Zugzwang');
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
});

it('changes the header action with the tab', () => {
  visit('/review');
  expect(headerLink('Importar partidas')).toHaveAttribute('href', '/review/import');
  cleanup();

  for (const path of ['/review/import', '/review/train']) {
    visit(path);
    expect(headerLinks()).toHaveLength(0);
    cleanup();
  }

  seedMistakes(1);
  visit('/review/mistakes');
  expect(headerLink('Treinar meus erros (1)')).toHaveAttribute('href', '/review/train');
});

it('follows the language without remounting the header', () => {
  visit('/review');
  const heading = screen.getByRole('heading', { level: 1 });
  const nav = screen.getByRole('navigation', { name: 'Partidas' });
  act(() => setLocale('en'));
  expect(heading).toHaveTextContent('Games');
  expect(screen.getByRole('heading', { level: 1 })).toBe(heading);
  expect(screen.getByRole('navigation', { name: 'Games' })).toBe(nav);
  expect(within(nav).getAllByRole('link').map((a) => a.textContent)).toEqual([
    'My games',
    'Import',
    'Where I go wrong',
    'Train my mistakes',
  ]);
  expect(headerLink('Import games')).toHaveAttribute('href', '/review/import');
  expect(document.title).toBe('My games · Zugzwang');
});

it('game review has no tabs', () => {
  visit('/review/game/unknown');
  expect(screen.queryByRole('navigation', { name: 'Partidas' })).toBeNull();
});

it.each([
  ['/review', 'Nenhuma partida ainda.'],
  ['/review/mistakes', 'Ainda não há partidas revisadas com a sua cor definida.'],
  ['/review/train', 'Ainda não há exercícios.'],
])('keeps heading levels in order on the empty %s', (path, empty) => {
  visit(path);
  expect(screen.getByRole('heading', { level: 2, name: empty })).toBeInTheDocument();
  expectHeadingOrder();
});

it('keeps heading levels in order when no game matches the filter', () => {
  saveGame({ pgn: '[White "Eu"]\n[Black "Magnus"]\n[Result "*"]\n\n1. e4 e5 *', white: 'Eu', black: 'Magnus', result: '*', playerColor: 'white', source: 'pgn', playedAt: null });
  visit('/review');
  fireEvent.click(screen.getByRole('radio', { name: 'Revisadas (0)' }));
  expect(screen.getByRole('heading', { level: 2, name: 'Nenhuma partida neste filtro.' })).toBeInTheDocument();
  expectHeadingOrder();
});
