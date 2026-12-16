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
  // The focus and scroll happen in a passive effect, which can run after the text appears.
  await waitFor(() => expectReport(`${site} (Alex)`, '1 partida importada.'));
});

it('offsets the report scroll on desktop only: below lg the page scroll padding already clears the top bar', () => {
  fireEvent.change(screen.getByLabelText('Texto do PGN'), { target: { value: pgn } });
  fireEvent.click(screen.getByRole('button', { name: 'Importar PGN' }));
  const report = screen.getByRole('region', { name: 'Resultado — PGN' });
  expect(report).toHaveClass('lg:scroll-mt-16');
  expect(report).not.toHaveClass('scroll-mt-16');
});

/** The card that holds a form control. */
function cardOf(control: HTMLElement): HTMLElement {
  const card = control.closest('section');
  if (!card) throw new Error('control outside a card');
  return card;
}

it('announces each import error beside its form', async () => {
  const pgnInput = screen.getByLabelText('Texto do PGN');
  const pgnCard = cardOf(pgnInput);
  const importPgn = screen.getByRole('button', { name: 'Importar PGN' });
  fireEvent.change(pgnInput, { target: { value: 'isto não é uma partida' } });
  fireEvent.click(importPgn);
  const pgnAlert = within(pgnCard).getByRole('alert');
  expect(pgnAlert).toHaveTextContent('Partida 1: PGN inválido ou mal formatado');
  expect(pgnInput).toHaveValue('isto não é uma partida');
  // The same failing submit announces again: the alert is a new node.
  fireEvent.click(importPgn);
  expect(within(pgnCard).getByRole('alert')).not.toBe(pgnAlert);
  fireEvent.change(pgnInput, { target: { value: 'isto também não' } });
  expect(within(pgnCard).queryByRole('alert')).toBeNull();

  vi.mocked(fetchLichessGames).mockRejectedValue(new Error('falhou'));
  const userInput = screen.getByLabelText('Nome de usuário no Lichess');
  const lichessCard = cardOf(userInput);
  fireEvent.change(userInput, { target: { value: 'Alex' } });
  fireEvent.click(within(lichessCard).getByRole('button', { name: 'Importar do Lichess' }));
  expect(await within(lichessCard).findByRole('alert')).toHaveTextContent('falhou');
  expect(screen.getAllByRole('alert')).toHaveLength(1);
  expect(within(lichessCard).getByRole('button', { name: 'Importar do Lichess' })).toBeEnabled();
  fireEvent.change(userInput, { target: { value: 'Alexa' } });
  expect(within(lichessCard).queryByRole('alert')).toBeNull();
});

it('labels the usernames field', () => {
  const field = screen.getByLabelText('Seus nomes de usuário');
  expect(field).toHaveValue('');
  fireEvent.change(field, { target: { value: 'Alex, alex99' } });
  fireEvent.blur(field);
  expect(JSON.parse(localStorage.getItem('zugzwang:review:profile') ?? '{}')).toMatchObject({ usernames: ['Alex', 'alex99'] });
});

it.each([
  ['Lichess', fetchLichessGames],
  ['Chess.com', fetchChessComGames],
] as const)('offers 1, 5, 10, 20 and 50 recent games on %s, 20 preselected, and fetches the chosen count', (site, fetcher) => {
  vi.mocked(fetcher).mockResolvedValue([]);
  const card = cardOf(screen.getByLabelText(`Nome de usuário no ${site}`));
  const count = within(card).getByRole('combobox', { name: 'Partidas recentes' });
  expect(within(count).getAllByRole('option').map((o) => o.textContent)).toEqual(['1', '5', '10', '20', '50']);
  expect(count).toHaveValue('20');

  fireEvent.change(count, { target: { value: '1' } });
  fireEvent.change(within(card).getByLabelText(`Nome de usuário no ${site}`), { target: { value: 'Alex' } });
  fireEvent.click(within(card).getByRole('button', { name: `Importar do ${site}` }));
  expect(fetcher).toHaveBeenLastCalledWith('Alex', expect.objectContaining({ max: 1 }));
});
