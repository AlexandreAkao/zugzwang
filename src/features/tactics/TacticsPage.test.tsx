import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setLocale } from '../../i18n/index.ts';
import { STORAGE_PREFIX } from '../../lib/storage.ts';
import TacticsPage from './TacticsPage.tsx';
import * as trainer from './trainer.ts';

vi.mock('../../components/Board.tsx', () => ({
  Board: (props: { fen: string }) => <div data-testid="board" data-fen={props.fen} />,
}));

const FILTERS_KEY = `${STORAGE_PREFIX}tactics:filters`;

function Location() {
  const location = useLocation();
  return <div data-testid="location">{location.pathname + location.search}</div>;
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/tactics" element={<TacticsPage />} />
      </Routes>
      <Location />
    </MemoryRouter>,
  );
}

const themeSelect = () => screen.getByLabelText('Tema') as HTMLSelectElement;

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('starting rating', () => {
  it.each([
    ['Iniciante', 900],
    ['Intermediário', 1300],
    ['Avançado', 1700],
    ['Pular', 1500],
  ] as const)('uses %s for the first puzzle and remembers it before any moves', (choice, rating) => {
    const pick = vi.spyOn(trainer, 'pickPuzzle');
    const view = renderAt('/tactics?theme=fork');
    expect(screen.getByText('Qual é o seu nível?')).toBeInTheDocument();
    expect(pick).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: choice }));
    expect(pick).toHaveBeenCalledTimes(1);
    const [, filters, stats] = pick.mock.calls[0];
    expect(filters).toEqual({ theme: 'fork', difficulty: 'auto' });
    expect(stats.rating).toBe(rating);
    expect(screen.getByTestId('board')).toHaveAttribute('data-fen', pick.mock.results[0].value.fen);
    expect(screen.getByTestId('tactics-rating')).toHaveTextContent(String(rating));
    expect(JSON.parse(localStorage.getItem(STORAGE_PREFIX + trainer.STATS_KEY)!)).toMatchObject({ rating, played: 0 });
    view.unmount();
    renderAt('/tactics');
    expect(screen.queryByText('Qual é o seu nível?')).toBeNull();
    expect(screen.getByTestId('tactics-rating')).toHaveTextContent(String(rating));
  });

  it('waits for the level even if the theme changes first', () => {
    setLocale('en');
    const pick = vi.spyOn(trainer, 'pickPuzzle');
    renderAt('/tactics');
    fireEvent.change(screen.getByLabelText('Theme'), { target: { value: 'skewer' } });
    expect(pick).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Beginner' }));
    expect(pick.mock.calls[0][1].theme).toBe('skewer');
    expect(pick.mock.calls[0][2].rating).toBe(900);
  });

  it('uses automatic difficulty for a new rating even with a previously saved manual range', () => {
    localStorage.setItem(FILTERS_KEY, JSON.stringify({ theme: 'pin', difficulty: 'hard' }));
    const pick = vi.spyOn(trainer, 'pickPuzzle');
    renderAt('/tactics');
    fireEvent.click(screen.getByRole('button', { name: 'Iniciante' }));
    expect(pick.mock.calls[0][1]).toEqual({ theme: 'pin', difficulty: 'auto' });
  });

  it('keeps an existing rating even if no puzzles have been played', () => {
    trainer.saveStats({ ...trainer.emptyStats(), rating: 1412 });
    renderAt('/tactics');
    expect(screen.queryByText('Qual é o seu nível?')).toBeNull();
    expect(screen.getByTestId('tactics-rating')).toHaveTextContent('1412');
    expect(screen.getByTestId('puzzle-feedback')).toBeInTheDocument();
  });
});

it('sounds only the actual setup and solution moves, even if the previous puzzle was skipped', () => {
  trainer.saveStats(trainer.emptyStats());
  vi.useFakeTimers();
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
  renderAt('/tactics');
  advance(400);
  vi.spyOn(trainer, 'pickPuzzle').mockReturnValueOnce({
    id: 'back-rank',
    fen: '6k1/5ppp/8/8/8/8/r4PPP/R5K1 b - - 0 1',
    moves: ['a2a8', 'a1a8'], // ...Ra8 Rxa8#
    rating: 1000,
    themes: ['backRankMate'],
  });
  fireEvent.click(screen.getByRole('button', { name: 'Pular' }));
  advance(400);
  expect(play).not.toHaveBeenCalled();
  advance(300);
  expect(play).toHaveBeenCalledTimes(1);
  expect(play.mock.contexts[0]).toHaveAttribute('src', '/sounds/felt/move.wav');
  fireEvent.click(screen.getByRole('button', { name: 'Ver solução' }));
  expect(play).toHaveBeenCalledTimes(1);
  advance(700);
  expect(play).toHaveBeenCalledTimes(2);
  expect(play.mock.contexts[1]).toHaveAttribute('src', '/sounds/felt/capture-check.wav');
});

describe('TacticsPage ?theme= parameter', () => {
  it('preselects the theme from the URL without overwriting the saved filters', () => {
    localStorage.setItem(FILTERS_KEY, JSON.stringify({ theme: 'pin', difficulty: 'auto' }));
    renderAt('/tactics?theme=fork');
    expect(themeSelect().value).toBe('fork');
    expect(JSON.parse(localStorage.getItem(FILTERS_KEY)!)).toEqual({ theme: 'pin', difficulty: 'auto' });
  });

  it("falls back to 'all' for an unknown theme", () => {
    localStorage.setItem(FILTERS_KEY, JSON.stringify({ theme: 'pin', difficulty: 'auto' }));
    renderAt('/tactics?theme=nope');
    expect(themeSelect().value).toBe('all');
  });

  it('keeps the saved theme without the parameter', () => {
    localStorage.setItem(FILTERS_KEY, JSON.stringify({ theme: 'pin', difficulty: 'auto' }));
    renderAt('/tactics');
    expect(themeSelect().value).toBe('pin');
  });

  it('saves a filter change and drops the parameter from the URL', () => {
    renderAt('/tactics?theme=fork');
    expect(screen.getByTestId('location').textContent).toBe('/tactics?theme=fork');
    fireEvent.change(themeSelect(), { target: { value: 'skewer' } });
    expect(themeSelect().value).toBe('skewer');
    expect(JSON.parse(localStorage.getItem(FILTERS_KEY)!)).toMatchObject({ theme: 'skewer' });
    expect(screen.getByTestId('location').textContent).toBe('/tactics');
  });
});
