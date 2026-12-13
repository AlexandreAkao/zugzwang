import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfirmHost } from '../../components/ui/index.ts';
import { listGames } from '../../lib/games.ts';
import { saveJSON } from '../../lib/storage.ts';
import PlayPage from './PlayPage.tsx';

const engine = vi.hoisted(() => ({ replies: [] as ((uci: string) => void)[] }));
vi.mock('../../engine/index.ts', () => ({
  getEngine: () => ({
    newGame: () => Promise.resolve(),
    bestMove: () => new Promise<string>((resolve) => engine.replies.push(resolve)),
    stop: () => {},
  }),
}));

/** Longer than the bot's minimum reply delay. */
const botDelay = () => act(() => new Promise((r) => setTimeout(r, 450)));

beforeEach(() => {
  localStorage.clear();
  engine.replies = [];
  vi.spyOn(Math, 'random').mockReturnValue(0.99); // never a random bot move
  // Black (the bot) is to move and has mate in one: 2... Qh4#.
  saveJSON('play:current', { playerColor: 'white', levelId: 3, moves: ['f2f3', 'e7e5', 'g2g4'], startedAt: '2026-12-13T12:00:00.000Z' });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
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
    expect(screen.queryByTestId('game-verdict')).toBeNull();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(engine.replies).toHaveLength(2));
    engine.replies[1]('d8h4');
    await botDelay();
    expect(listGames()).toHaveLength(1);
    expect(screen.getByTestId('game-verdict')).toBeInTheDocument();
  });
});
