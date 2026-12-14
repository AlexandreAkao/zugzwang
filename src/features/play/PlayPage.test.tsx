import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfirmHost } from '../../components/ui/index.ts';
import { listGames } from '../../lib/games.ts';
import { saveJSON } from '../../lib/storage.ts';
import PlayPage from './PlayPage.tsx';

const engine = vi.hoisted(() => ({ replies: [] as ((uci: string) => void)[], bestMove: vi.fn() }));
vi.mock('../../engine/index.ts', () => ({
  getEngine: () => ({
    newGame: () => Promise.resolve(),
    bestMove: engine.bestMove,
    stop: () => {},
  }),
}));

/** Longer than the bot's minimum reply delay. */
const botDelay = () => act(() => new Promise((r) => setTimeout(r, 450)));

beforeEach(() => {
  localStorage.clear();
  engine.replies = [];
  engine.bestMove.mockReset().mockImplementation(() => new Promise<string>((resolve) => engine.replies.push(resolve)));
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  vi.spyOn(Math, 'random').mockReturnValue(0.99); // never a random bot move
  // Black (the bot) is to move and has mate in one: 2... Qh4#.
  saveJSON('play:current', { playerColor: 'white', levelId: 3, moves: ['f2f3', 'e7e5', 'g2g4'], startedAt: '2026-12-13T12:00:00.000Z' });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('retries the failed bot move in the same game and clears the error', async () => {
  engine.bestMove.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce('b8c6');
  render(<MemoryRouter><PlayPage /></MemoryRouter>);
  expect(await screen.findByText('offline')).toBeInTheDocument();
  const retry = screen.getByRole('button', { name: 'Tentar de novo' });
  expect(screen.queryByText('Stockfish está pensando…')).toBeNull();
  vi.mocked(Math.random).mockReturnValue(0); // retry the engine even at levels with random moves
  fireEvent.click(retry);
  expect(await screen.findByText('Sua vez')).toBeInTheDocument();
  expect(engine.bestMove).toHaveBeenCalledTimes(2);
  expect(engine.bestMove.mock.calls[1]).toEqual(engine.bestMove.mock.calls[0]);
  expect(screen.queryByText('offline')).toBeNull();
  expect(retry).not.toBeInTheDocument();
});

describe('PlayPage confirmations', () => {
  it.each([
    ['Desistir', 'Desistir'],
    ['Nova partida', 'Nova partida'],
  ])('holds the bot while the "%s" confirmation is open, and resumes on cancel', async (trigger) => {
    render(
      <MemoryRouter>
        <PlayPage />
        <ConfirmHost />
      </MemoryRouter>,
    );
    await waitFor(() => expect(engine.replies).toHaveLength(1));
    fireEvent.click(screen.getByRole('button', { name: trigger }));
    const dialog = await screen.findByRole('dialog', { name: trigger });

    engine.replies[0]('d8h4');
    await botDelay();
    expect(listGames()).toHaveLength(0);
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
    expect(screen.queryByTestId('game-verdict')).toBeNull();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(engine.replies).toHaveLength(2));
    engine.replies[1]('d8h4');
    await botDelay();
    expect(listGames()).toHaveLength(1);
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1);
    expect(vi.mocked(HTMLMediaElement.prototype.play).mock.contexts[0]).toHaveAttribute('src', '/sounds/felt/check.wav');
    expect(screen.getByTestId('game-verdict')).toBeInTheDocument();
  });
});

describe('PlayPage confirmed actions', () => {
  function renderPage() {
    render(
      <MemoryRouter>
        <PlayPage />
        <ConfirmHost />
      </MemoryRouter>,
    );
  }

  it('resigning after confirmation saves the game as a loss and clears the current game', async () => {
    renderPage();
    await waitFor(() => expect(engine.replies).toHaveLength(1));
    fireEvent.click(screen.getByRole('button', { name: 'Desistir' }));
    const dialog = await screen.findByRole('dialog', { name: 'Desistir' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Desistir' }));

    await waitFor(() => expect(listGames()).toHaveLength(1));
    const [saved] = listGames();
    expect(saved).toMatchObject({ result: '0-1', playerColor: 'white', source: 'bot' });
    expect(saved.pgn).toContain('1. f3 e5 2. g4');
    expect(localStorage.getItem('zugzwang:play:current')).toBeNull();
    expect(screen.getByTestId('game-verdict')).toHaveTextContent('Você perdeu');
    expect(screen.queryByRole('dialog', { name: 'Desistir' })).toBeNull();
  });

  it('a confirmed new game abandons the current one unsaved and starts a fresh one', async () => {
    renderPage();
    await waitFor(() => expect(engine.replies).toHaveLength(1));
    fireEvent.click(screen.getByRole('button', { name: 'Nova partida' }));
    const dialog = await screen.findByRole('dialog', { name: 'Nova partida' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Nova partida' }));

    const start = await screen.findByRole('button', { name: 'Começar partida' });
    expect(localStorage.getItem('zugzwang:play:current')).toBeNull();
    expect(listGames()).toHaveLength(0);

    fireEvent.click(start);
    await waitFor(() => expect(localStorage.getItem('zugzwang:play:current')).not.toBeNull());
    const current = JSON.parse(localStorage.getItem('zugzwang:play:current') ?? 'null');
    expect(current).toMatchObject({ playerColor: 'white', levelId: 3, moves: [] });
    expect(current.startedAt).not.toBe('2026-12-13T12:00:00.000Z');
    expect(listGames()).toHaveLength(0);
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
  });

  it('plays one clip each for a human capture and the bot recapture', async () => {
    saveJSON('play:current', { playerColor: 'white', levelId: 3, moves: ['e2e4', 'd7d5'], startedAt: '2026-12-13T12:00:00.000Z' });
    renderPage();
    const play = vi.mocked(HTMLMediaElement.prototype.play);
    fireEvent.click(document.querySelector('[data-square="e4"]')!);
    expect(play).not.toHaveBeenCalled();
    fireEvent.click(document.querySelector('[data-square="d5"]')!);
    expect(play).toHaveBeenCalledTimes(1);
    expect(play.mock.contexts[0]).toHaveAttribute('src', '/sounds/felt/capture.wav');
    engine.replies[0]('d8d5');
    await botDelay();
    expect(play).toHaveBeenCalledTimes(2);
    expect(play.mock.contexts[1]).toHaveAttribute('src', '/sounds/felt/capture.wav');
  });
});
