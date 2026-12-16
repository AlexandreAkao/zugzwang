import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BoardProps } from '../../components/Board.tsx';
import { BOARD_ARROW } from '../../components/boardTheme.ts';
import { setLocale, type Locale } from '../../i18n/index.ts';
import { displaySan } from '../../lib/chess.ts';
import { STORAGE_PREFIX } from '../../lib/storage.ts';
import { REDUCED_MOTION_QUERY } from '../../lib/useMediaQuery.ts';
import { setMediaQuery } from '../../test/matchMedia.ts';
import { expectHeadingOrder } from '../../test/headings.ts';
import { tacticsMessages } from './messages.ts';
import { PUZZLES, type Puzzle } from './puzzles.ts';
import TacticsPage from './TacticsPage.tsx';
import * as trainer from './trainer.ts';

// The props of the latest board render, so tests can play moves and read the marks.
const board = vi.hoisted(() => ({ props: null as BoardProps | null }));

vi.mock('../../components/Board.tsx', () => ({
  Board: (props: BoardProps) => {
    board.props = props;
    return <div data-testid="board" data-fen={props.fen} />;
  },
}));

const FILTERS_KEY = `${STORAGE_PREFIX}tactics:filters`;
const DESKTOP = '(min-width: 64rem)';

const BACK_RANK: Puzzle = {
  id: 'back-rank',
  fen: '6k1/5ppp/8/8/8/8/r4PPP/R5K1 b - - 0 1',
  moves: ['a2a8', 'a1a8'], // ...Ra8 Rxa8#
  rating: 1000,
  themes: ['backRankMate'],
};

const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
const live = () => document.querySelector('[aria-live="polite"]')!;
const props = () => board.props!;

/** Plays a move on the board as a drop would, returning whether the page accepted it. */
function play(from: string, to: string): boolean {
  let accepted = false;
  act(() => { accepted = props().onMove!({ from, to }); });
  return accepted;
}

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

  it('shows the default rating for saved stats whose rating is not a number', () => {
    localStorage.setItem(STORAGE_PREFIX + trainer.STATS_KEY, JSON.stringify({ rating: null, played: 3 }));
    renderAt('/tactics');
    expect(screen.queryByText('Qual é o seu nível?')).toBeNull();
    expect(screen.getByTestId('tactics-rating')).toHaveTextContent(String(trainer.INITIAL_RATING));
    expect(screen.getByTestId('tactics-rating')).not.toHaveTextContent('null');
  });
});

it('sounds only the actual setup and solution moves, even if the previous puzzle was skipped', () => {
  trainer.saveStats(trainer.emptyStats());
  vi.useFakeTimers();
  const sound = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  renderAt('/tactics');
  advance(400);
  vi.spyOn(trainer, 'pickPuzzle').mockReturnValueOnce(BACK_RANK);
  fireEvent.click(screen.getByRole('button', { name: 'Pular' }));
  advance(400);
  expect(sound).not.toHaveBeenCalled();
  advance(300);
  expect(sound).toHaveBeenCalledTimes(1);
  expect(sound.mock.contexts[0]).toHaveAttribute('src', '/sounds/felt/move.wav');
  fireEvent.click(screen.getByRole('button', { name: 'Ver solução' }));
  expect(sound).toHaveBeenCalledTimes(1);
  advance(700);
  expect(sound).toHaveBeenCalledTimes(2);
  expect(sound.mock.contexts[1]).toHaveAttribute('src', '/sounds/felt/capture-check.wav');
});

describe('wrong moves', () => {
  it.each([
    ['pt-BR', false],
    ['en', false],
    ['pt-BR', true],
    ['en', true],
  ] as const)('rejects twice and solves without exposing the answer (%s, reduced motion: %s)', (locale: Locale, reduced) => {
    setLocale(locale);
    setMediaQuery(REDUCED_MOTION_QUERY, reduced);
    const m = tacticsMessages[locale];
    vi.useFakeTimers({ now: new Date(2027, 0, 1) });
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    trainer.saveStats(trainer.emptyStats());
    vi.spyOn(trainer, 'pickPuzzle').mockReturnValueOnce(BACK_RANK);
    renderAt('/tactics');
    advance(700);
    const fen = props().fen;
    const region = live();
    let afterFirst: trainer.TacticsStats | undefined;

    for (let attempt = 0; attempt < 2; attempt++) {
      const previous = region.firstChild;
      const accepted = play('h2', 'h3');
      expect(accepted).toBe(false);
      expect(region.firstChild).not.toBe(previous);
      expect(props().fen).toBe(fen);
      expect(props().interactive).toBe(true);
      expect(props().arrows).toEqual([{ from: 'h2', to: 'h3', color: BOARD_ARROW.danger }]);
      expect(screen.getByTestId('puzzle-feedback')).toHaveTextContent('h3');
      expect(region).toHaveTextContent('h3');
      expect(region).toHaveTextContent(m.feedback.wrong);
      expect(region).toHaveTextContent(m.feedback.yourTurn('white'));
      // Neither the figurines on screen nor the plain SAN the live line uses, nor a hint square.
      expect(document.body.textContent).not.toContain(displaySan('Rxa8#'));
      expect(document.body.textContent).not.toContain('Rxa8');
      expect(props().squareStyles).toBeUndefined();
      expect(screen.queryByTestId('puzzle-solution')).toBeNull();
      expect(trainer.loadStats()).toMatchObject({ played: 1, solved: 0, streak: 0, reviews: [{ id: 'back-rank', box: 1, due: '2027-01-02' }] });
      expect(screen.queryByText(m.review)).toBeNull();
      if (afterFirst) expect(trainer.loadStats()).toEqual(afterFirst);
      else afterFirst = trainer.loadStats();
    }

    expect(play('a1', 'a8')).toBe(true);
    expect(props().arrows).toEqual([]);
    expect(trainer.loadStats()).toEqual(afterFirst);
    expect(screen.getByTestId('puzzle-feedback')).toHaveTextContent(m.feedback.solvedWithError);
  });

  it('shows the source and target of an illegal drop', () => {
    vi.useFakeTimers({ now: new Date(2027, 0, 1) });
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    trainer.saveStats(trainer.emptyStats());
    vi.spyOn(trainer, 'pickPuzzle').mockReturnValueOnce(BACK_RANK);
    renderAt('/tactics');
    advance(700);
    expect(play('a1', 'h8')).toBe(false);
    expect(props().arrows).toEqual([{ from: 'a1', to: 'h8', color: BOARD_ARROW.danger }]);
    expect(screen.getByTestId('puzzle-feedback')).toHaveTextContent('a1–h8');
    expect(live()).toHaveTextContent('a1–h8');
    expect(trainer.loadStats()).toMatchObject({ played: 1, solved: 0 });
  });

  it('only reveals on request', () => {
    const m = tacticsMessages['pt-BR'];
    vi.useFakeTimers({ now: new Date(2027, 0, 1) });
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    trainer.saveStats(trainer.emptyStats());
    vi.spyOn(trainer, 'pickPuzzle').mockReturnValueOnce(BACK_RANK);
    renderAt('/tactics');
    advance(700);
    expect(props().squareStyles).toBeUndefined();
    play('h2', 'h3');
    fireEvent.click(screen.getByRole('button', { name: m.hint }));
    expect(props().squareStyles?.a1).toBeDefined();
    expect(props().arrows).toEqual([]);
    expect(screen.queryByTestId('puzzle-solution')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: m.showSolution }));
    expect(props().arrows?.[0].color).toBe(BOARD_ARROW.success);
    expect(props().squareStyles).toBeUndefined();
    advance(700);
    expect(props().arrows).toEqual([]);
    expect(screen.getByTestId('puzzle-solution')).toBeVisible();
  });
});

describe('workspace', () => {
  it('announces both opponent moves and keeps progress in its tab', () => {
    const m = tacticsMessages['pt-BR'];
    vi.useFakeTimers({ now: new Date(2027, 0, 1) });
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    trainer.saveStats(trainer.emptyStats());
    vi.spyOn(trainer, 'pickPuzzle').mockReturnValueOnce(PUZZLES.find((p) => p.id === '007tv')!);
    const view = renderAt('/tactics');
    advance(700);
    expect(live()).toHaveTextContent('Qxg5');
    expect(live()).toHaveTextContent(m.feedback.yourTurn('white'));
    expect(play('f3', 'f7')).toBe(true);
    expect(live()).toHaveTextContent(m.feedback.correct);
    advance(450);
    expect(live()).toHaveTextContent('Kd8');
    expect(live()).toHaveTextContent(m.feedback.findNext('white'));
    view.unmount();

    setMediaQuery(DESKTOP, true);
    trainer.saveStats({ ...trainer.emptyStats(), played: 10, solved: 7, themes: { fork: { attempts: 10, solved: 7 } } });
    renderAt('/tactics');
    expect(screen.getByRole('tabpanel')).toBe(screen.getByRole('tabpanel', { name: m.puzzle }));
    fireEvent.click(screen.getByRole('tab', { name: m.performance }));
    expect(screen.getByRole('progressbar', { name: 'Garfo' })).toHaveAttribute('aria-valuenow', '70');
    expect(screen.getByRole('tabpanel', { name: m.performance })).toHaveTextContent('7/10');
    fireEvent.click(screen.getByRole('tab', { name: m.filters }));
    expect(screen.getByRole('tabpanel')).toHaveTextContent(m.source);
  });

  it('the problem tab shows the rating and the active filter', () => {
    setMediaQuery(DESKTOP, true);
    trainer.saveStats({ ...trainer.emptyStats(), rating: 1620 });
    renderAt('/tactics');
    const panel = within(screen.getByRole('tabpanel', { name: 'Problema' }));
    const figure = (label: string) => panel.getByText(label, { selector: 'dt' }).nextElementSibling;
    expect(figure('Seu rating')).toHaveTextContent('1620');
    expect(figure('Seu rating')).toHaveClass('tabular-nums');
    expect(figure('Tema')).toHaveTextContent('Todos');
    expect(figure('Dificuldade')).toHaveTextContent('Automático');
  });

  it('hides Performance until there are stats and keeps the level choice in Problem', () => {
    const m = tacticsMessages.en;
    setLocale('en');
    setMediaQuery(DESKTOP, true);
    renderAt('/tactics');
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual([m.puzzle, m.filters]);
    expect(screen.getByRole('tabpanel', { name: m.puzzle })).toHaveTextContent(m.level);
    expect(props().interactive).toBe(false);
    fireEvent.click(screen.getByRole('tab', { name: m.filters }));
    expect(screen.getByRole('radio', { name: 'Hard' })).toBeDisabled();
    fireEvent.click(screen.getByRole('tab', { name: m.puzzle }));
    fireEvent.click(screen.getByRole('button', { name: m.skip }));
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual([m.puzzle, m.performance, m.filters]);
  });

  it('keeps the filters when no puzzle matches', () => {
    localStorage.setItem(FILTERS_KEY, JSON.stringify({ theme: 'pin', difficulty: 'hard' }));
    trainer.saveStats(trainer.emptyStats());
    const pick = vi.spyOn(trainer, 'pickPuzzle').mockReturnValue(null);
    renderAt('/tactics');
    expect(screen.getByRole('heading', { name: 'Nenhum problema com esses filtros' })).toBeInTheDocument();
    expect(screen.getByText('Escolha outro tema ou outra dificuldade.')).toBeInTheDocument();
    expect(themeSelect()).toBeInTheDocument();
    expect(props().interactive).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    expect(JSON.parse(localStorage.getItem(FILTERS_KEY)!)).toEqual(trainer.DEFAULT_FILTERS);
    expect(pick).toHaveBeenLastCalledWith(expect.anything(), trainer.DEFAULT_FILTERS, expect.anything(), undefined);
    expect(themeSelect().value).toBe('all');
  });

  it('labels the puzzle actions without emoji', () => {
    vi.useFakeTimers({ now: new Date(2027, 0, 1) });
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    trainer.saveStats(trainer.emptyStats());
    vi.spyOn(trainer, 'pickPuzzle').mockReturnValueOnce(BACK_RANK);
    renderAt('/tactics');
    advance(700);
    for (const name of ['Dica', 'Ver solução', 'Pular']) {
      expect(screen.getByRole('button', { name }).querySelector('svg')).not.toBeNull();
    }
    expect(play('a1', 'a8')).toBe(true);
    const next = screen.getByTestId('next-puzzle');
    expect(next).toHaveAccessibleName('Próximo');
    expect(next.querySelector('svg')).not.toBeNull();
    expect(within(screen.getByTestId('puzzle-feedback')).getByText('Resolvido!')).toBeInTheDocument();
  });

  it('marks a streak of three', () => {
    const streakValue = () => within(screen.getByText('Sequência').parentElement!.parentElement!).getByText(/^\d+$/);
    trainer.saveStats({ ...trainer.emptyStats(), streak: 2, bestStreak: 2 });
    const view = renderAt('/tactics');
    expect(streakValue()).toHaveTextContent('2');
    expect(streakValue()).not.toHaveClass('text-success');
    view.unmount();
    trainer.saveStats({ ...trainer.emptyStats(), streak: 3, bestStreak: 3 });
    renderAt('/tactics');
    expect(streakValue()).toHaveTextContent(/^3$/);
    expect(streakValue()).toHaveClass('text-success');
    expect(document.body.textContent).not.toContain('🔥');
  });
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

describe('mistake reviews', () => {
  const puzzle = PUZZLES.find((p) => p.moves.length === 2 && p.themes.includes('mateIn1'))!;
  const other = PUZZLES.find((p) => !p.themes.includes('mateIn1'))!;
  const due = { id: puzzle.id, box: 2, due: '2027-01-01' };
  const reviews = [due, { ...due, id: other.id, due: '2026-12-30' }];

  it('counts all due mistakes, prunes missing IDs and leaves the rating out of review feedback', () => {
    vi.useFakeTimers({ now: new Date(2027, 0, 1) });
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    trainer.saveStats({ ...trainer.emptyStats(), reviews: [...reviews, { ...due, id: 'missing' }] });
    renderAt('/tactics?theme=mateIn1');
    expect(trainer.loadStats().reviews).toEqual(reviews);
    expect(screen.getByTestId('board')).toHaveAttribute('data-fen', puzzle.fen);
    expect(screen.getByText('Revisão de erro')).toBeInTheDocument();
    expect(screen.getByText('2 erros para rever hoje')).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(700); });
    fireEvent.click(screen.getByRole('button', { name: 'Ver solução' }));
    act(() => { vi.advanceTimersByTime(700); });
    expect(screen.getByText('1 erro para rever hoje')).toBeInTheDocument();
    expect(screen.getByTestId('puzzle-feedback')).not.toHaveTextContent('Seu rating');
    expect(trainer.loadStats().reviews?.[0]).toEqual({ ...due, box: 1, due: '2027-01-02' });
    vi.setSystemTime(new Date(2027, 0, 2));
    fireEvent.click(screen.getByTestId('next-puzzle'));
    expect(screen.getByTestId('board')).toHaveAttribute('data-fen', puzzle.fen);
    expect(screen.getByText('2 erros para rever hoje')).toBeInTheDocument();
  });

  it('does not repeat a skipped review after more skips or filter changes', () => {
    setLocale('en');
    vi.useFakeTimers({ now: new Date(2027, 0, 1) });
    trainer.saveStats({ ...trainer.emptyStats(), reviews: [due] });
    renderAt('/tactics');
    expect(screen.getByText('Mistake review')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    fireEvent.change(screen.getByLabelText('Theme'), { target: { value: 'mateIn1' } });
    expect(screen.queryByText('Mistake review')).toBeNull();
    expect(screen.getByText('1 mistake to review today')).toBeInTheDocument();
  });

  it('starts old stats with no queue and schedules a revealed puzzle at local midnight', () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 31, 23, 50) });
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    trainer.saveStats({ ...trainer.emptyStats(), played: 5 });
    vi.spyOn(trainer, 'pickPuzzle').mockReturnValueOnce(puzzle);
    renderAt('/tactics');
    expect(screen.queryByText('Revisão de erro')).toBeNull();
    act(() => { vi.advanceTimersByTime(700); });
    fireEvent.click(screen.getByRole('button', { name: 'Ver solução' }));
    act(() => { vi.advanceTimersByTime(700); });
    expect(trainer.loadStats()).toMatchObject({ played: 6, reviews: [{ ...due, box: 1 }] });
    expect(screen.queryByText(/para rever hoje/)).toBeNull();
    act(() => { vi.advanceTimersByTime(10 * 60_000); });
    expect(screen.getByText('1 erro para rever hoje')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('next-puzzle'));
    expect(screen.getByText('Revisão de erro')).toBeInTheDocument();
  });

  it.each(['pt-BR', 'en'] as const)('keeps review scheduling across tabs and retries (%s)', (locale) => {
    setLocale(locale);
    setMediaQuery(DESKTOP, true);
    const m = tacticsMessages[locale];
    vi.useFakeTimers({ now: new Date(2027, 0, 1) });
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    const before: trainer.TacticsStats = {
      ...trainer.emptyStats(1412),
      reviews,
      played: 10,
      solved: 7,
      streak: 3,
      bestStreak: 4,
      themes: { fork: { attempts: 10, solved: 7 } },
    };
    trainer.saveStats(before);
    renderAt('/tactics?theme=mateIn1');
    advance(700);
    expect(screen.getByRole('tabpanel', { name: m.puzzle })).toHaveTextContent(m.review);
    fireEvent.click(screen.getByRole('tab', { name: m.performance }));
    expect(screen.getByRole('tabpanel', { name: m.performance })).toHaveTextContent(m.stats.due(2));
    fireEvent.click(screen.getByRole('tab', { name: m.puzzle }));

    const after = { ...before, reviews: [{ ...due, box: 1, due: '2027-01-02' }, reviews[1]] };
    expect(play('b2', 'b3')).toBe(false);
    expect(trainer.loadStats()).toEqual(after);
    expect(play('b2', 'b3')).toBe(false);
    expect(trainer.loadStats()).toEqual(after);
    expect(play('d7', 'e8')).toBe(true);
    expect(trainer.loadStats()).toEqual(after);

    expect(screen.getByTestId('puzzle-feedback')).toHaveTextContent(m.feedback.solvedWithError);
    expect(screen.getByTestId('puzzle-feedback')).not.toHaveTextContent(m.feedback.yourRating);
    fireEvent.click(screen.getByRole('tab', { name: m.performance }));
    expect(screen.getByRole('tabpanel', { name: m.performance })).toHaveTextContent(m.stats.due(1));
  });
});

describe('headings', () => {
  it('keeps heading levels in order on desktop with a puzzle', () => {
    setMediaQuery(DESKTOP, true);
    trainer.saveStats({ ...trainer.emptyStats(), rating: 1620 });
    renderAt('/tactics');
    expect(screen.getByTestId('board')).toBeInTheDocument();
    expectHeadingOrder();
  });

  it.each([
    ['desktop', true],
    ['phone', false],
  ])('keeps heading levels in order without puzzles for the filters, on %s', (_, desktop) => {
    setMediaQuery(DESKTOP, desktop);
    localStorage.setItem(FILTERS_KEY, JSON.stringify({ theme: 'pin', difficulty: 'hard' }));
    trainer.saveStats(trainer.emptyStats());
    vi.spyOn(trainer, 'pickPuzzle').mockReturnValue(null);
    renderAt('/tactics');
    expect(screen.getByRole('heading', { level: 3, name: 'Nenhum problema com esses filtros' })).toBeInTheDocument();
    expectHeadingOrder();
  });
});
