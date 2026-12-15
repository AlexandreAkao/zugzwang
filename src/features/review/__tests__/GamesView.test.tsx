import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ConfirmHost } from '../../../components/ui/index.ts';
import { getGame, listGames, saveGame } from '../../../lib/games.ts';
import GamesView from '../GamesView.tsx';

function save(black: string, moves: string) {
  return saveGame({ pgn: `[White "Eu"]\n[Black "${black}"]\n[Result "*"]\n\n${moves} *`, white: 'Eu', black, result: '*', playerColor: 'white', source: 'pgn', playedAt: null })!;
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(cleanup);

describe('GamesView', () => {
  it('deletes a game and its analysis after confirmation', async () => {
    const doomed = save('Magnus', '1. e4 e5');
    const kept = save('Hikaru', '1. d4 d5');
    localStorage.setItem(`zugzwang:review:analysis:${doomed.id}`, '{}');
    render(
      <MemoryRouter>
        <GamesView />
        <ConfirmHost />
      </MemoryRouter>,
    );

    const row = screen.getByText('Magnus').closest('tr');
    if (!row) throw new Error('row not found');
    expect(within(row).getByText('PGN')).toHaveClass('text-zinc-500');
    fireEvent.click(within(row).getByRole('button', { name: 'Excluir partida' }));
    const dialog = await screen.findByRole('dialog', { name: 'Excluir partida' });
    expect(dialog).toHaveTextContent('Excluir esta partida e sua análise?');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Excluir partida' }));

    await waitFor(() => expect(screen.queryByText('Magnus')).toBeNull());
    expect(getGame(doomed.id)).toBeUndefined();
    expect(listGames().map((g) => g.id)).toEqual([kept.id]);
    expect(localStorage.getItem(`zugzwang:review:analysis:${doomed.id}`)).toBeNull();
    expect(screen.getByText('Hikaru')).toBeInTheDocument();
  });
});
