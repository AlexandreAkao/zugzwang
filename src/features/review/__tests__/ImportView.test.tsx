import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { REDUCED_MOTION_QUERY } from '../../../lib/useMediaQuery.ts';
import { setMediaQuery } from '../../../test/matchMedia.ts';
import { fetchChessComGames, fetchLichessGames } from '../importers.ts';
import ImportView from '../ImportView.tsx';

vi.mock('../importers.ts', () => ({ fetchChessComGames: vi.fn(), fetchLichessGames: vi.fn() }));

const pgn = '1. e4 e5 *';
const scrollIntoView = vi.fn();
beforeEach(() => {
  scrollIntoView.mockClear();
  HTMLElement.prototype.scrollIntoView = scrollIntoView;
  render(<MemoryRouter><ImportView /></MemoryRouter>);
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
});

function expectReport(source: string, summary: string) {
  const report = screen.getByRole('region', { name: `Resultado — ${source}` });
  expect(report).toHaveFocus();
  expect(report).toHaveAttribute('tabindex', '-1');
  expect(within(report).getByRole('status')).toHaveTextContent(summary);
  expect(scrollIntoView.mock.contexts.at(-1)).toBe(report);
}

it('focuses and announces each report after pasting PGN and importing a file', async () => {
  const input = screen.getByLabelText('Texto do PGN');
  const submit = screen.getByRole('button', { name: 'Importar PGN' });
  fireEvent.change(input, { target: { value: pgn } });
  fireEvent.click(submit);
  expectReport('PGN', '1 partida importada.');
  expect(scrollIntoView).toHaveBeenCalledOnce();

  setMediaQuery(REDUCED_MOTION_QUERY, true);
  input.focus();
  fireEvent.change(screen.getByLabelText('Arquivo PGN'), { target: { files: [{ text: async () => pgn }] } });
  await waitFor(() => expect(input).toHaveValue(pgn));
  fireEvent.click(submit);
  expectReport('PGN', 'Nenhuma partida nova. 1 já estava salva.');
  expect(scrollIntoView).toHaveBeenCalledTimes(2);
  expect(scrollIntoView).toHaveBeenLastCalledWith(expect.objectContaining({ behavior: 'instant' }));
});

it.each([
  ['Lichess', fetchLichessGames],
  ['Chess.com', fetchChessComGames],
] as const)('brings the %s report into view', async (site, fetcher) => {
  vi.mocked(fetcher).mockResolvedValue([{
    pgn, white: 'Alex', black: 'Bob', result: '*', playerColor: 'white', playedAt: null, opening: null, url: null, speed: null,
  }]);
  fireEvent.change(screen.getByLabelText(`Nome de usuário no ${site}`), { target: { value: 'Alex' } });
  fireEvent.click(screen.getByRole('button', { name: `Importar do ${site}` }));
  await screen.findByText('1 partida importada.');
  expectReport(`${site} (Alex)`, '1 partida importada.');
});
