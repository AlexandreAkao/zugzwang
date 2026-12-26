import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ConfirmHost } from '../../../components/ui/index.ts';
import { dismissToast, getToast } from '../../../components/ui/toast.ts';
import { getGame, listGames, saveGame } from '../../../lib/games.ts';
import { setLocale } from '../../../i18n/index.ts';
import { saveJSON } from '../../../lib/storage.ts';
import { KEYS, loadIndex } from '../store.ts';
import { emptyClassCounts, type Color } from '../types.ts';
import { DESKTOP_QUERY } from '../../../lib/useMediaQuery.ts';
import { setMediaQuery } from '../../../test/matchMedia.ts';
import GamesView from '../GamesView.tsx';

function save(black: string, moves: string, playerColor: Color | null = 'white') {
  return saveGame({ pgn: `[White "Eu"]\n[Black "${black}"]\n[Result "*"]\n\n${moves} *`, white: 'Eu', black, result: '*', playerColor, source: 'pgn', playedAt: null })!;
}

function renderView() {
  return render(
    <MemoryRouter>
      <GamesView />
      <ConfirmHost />
    </MemoryRouter>,
  );
}

/** A node's text as a screen reader gets it: without the parts hidden by `aria-hidden`. */
function spokenText(node: Node): string {
  if (node instanceof Element && node.getAttribute('aria-hidden') === 'true') return '';
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? '';
  return [...node.childNodes].map(spokenText).join('');
}

const COUNTS = { white: emptyClassCounts(), black: emptyClassCounts() };

const list = () => screen.getByRole('region', { name: 'Minhas partidas' });

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  dismissToast();
});

describe('GamesView', () => {
  it.each([
    ['cards', false],
    ['table', true],
  ])('deletes from the %s and keeps focus in the list', async (_layout, desktop) => {
    setMediaQuery(DESKTOP_QUERY, desktop);
    const doomed = save('Magnus', '1. e4 e5');
    const kept = save('Hikaru', '1. d4 d5');
    localStorage.setItem(`zugzwang:review:analysis:${doomed.id}`, '{}');
    renderView();

    const row = screen.getByText('Magnus').closest(desktop ? 'tr' : 'li');
    if (!row) throw new Error('row not found');
    expect(within(row).getByText('PGN')).toBeInTheDocument();
    const deleteButton = within(row).getByRole('button', { name: 'Excluir partida' });
    // The dialog returns focus to whatever had it when it opened: here the deleted row's button.
    deleteButton.focus();
    fireEvent.click(deleteButton);
    const dialog = await screen.findByRole('dialog', { name: 'Excluir partida' });
    expect(dialog).toHaveTextContent('Excluir esta partida e sua análise?');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Excluir partida' }));

    await waitFor(() => expect(screen.queryByText('Magnus')).toBeNull());
    expect(getGame(doomed.id)).toBeUndefined();
    expect(listGames().map((g) => g.id)).toEqual([kept.id]);
    expect(localStorage.getItem(`zugzwang:review:analysis:${doomed.id}`)).toBeNull();
    expect(screen.getByText('Hikaru')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Minhas partidas' })).toHaveFocus();
    expect(getToast()?.message).toBe('Partida excluída.');
    expect(screen.queryAllByRole('table')).toHaveLength(desktop ? 1 : 0);
  });

  it('keeps focus in the list when the last game is deleted', async () => {
    save('Magnus', '1. e4 e5');
    renderView();

    const deleteButton = screen.getByRole('button', { name: 'Excluir partida' });
    deleteButton.focus();
    fireEvent.click(deleteButton);
    const dialog = await screen.findByRole('dialog', { name: 'Excluir partida' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Excluir partida' }));

    await waitFor(() => expect(screen.queryByText('Magnus')).toBeNull());
    expect(listGames()).toEqual([]);
    expect(within(list()).getByText('Nenhuma partida ainda.')).toBeInTheDocument();
    expect(list()).toHaveFocus();
  });

  it.each([
    ['cards', false],
    ['table', true],
  ])('deletes the selected games from the %s and keeps focus in the list', async (_layout, desktop) => {
    setMediaQuery(DESKTOP_QUERY, desktop);
    const doomed = save('Magnus', '1. e4 e5');
    const alsoDoomed = save('Hikaru', '1. d4 d5');
    const kept = save('Fabiano', '1. c4 c5');
    localStorage.setItem(`zugzwang:review:analysis:${doomed.id}`, '{}');
    saveJSON(KEYS.index, { [doomed.id]: { mistakes: [], accuracy: { white: 85.3, black: null }, counts: { white: { blunder: 2 }, black: { blunder: 0 } } } });
    renderView();

    // Nothing selected: no bulk button yet.
    expect(screen.queryByRole('button', { name: /Excluir selecionadas/ })).toBeNull();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Selecionar Eu × Magnus' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Selecionar Eu × Hikaru' }));
    const deleteSelected = screen.getByRole('button', { name: 'Excluir selecionadas (2)' });
    deleteSelected.focus();
    fireEvent.click(deleteSelected);
    const dialog = await screen.findByRole('dialog', { name: 'Excluir 2 partidas' });
    expect(dialog).toHaveTextContent('Excluir as 2 partidas selecionadas e suas análises?');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Excluir 2 partidas' }));

    await waitFor(() => expect(screen.queryByText('Magnus')).toBeNull());
    expect(screen.queryByText('Hikaru')).toBeNull();
    expect(screen.getByText('Fabiano')).toBeInTheDocument();
    expect(listGames().map((g) => g.id)).toEqual([kept.id]);
    expect(localStorage.getItem(`zugzwang:review:analysis:${doomed.id}`)).toBeNull();
    expect(localStorage.getItem(`zugzwang:review:analysis:${alsoDoomed.id}`)).toBeNull();
    expect(JSON.parse(localStorage.getItem('zugzwang:review:index') ?? 'null')).toEqual({});
    expect(getToast()?.message).toBe('2 partidas excluídas.');
    expect(list()).toHaveFocus();
    // The selection went with the games.
    expect(screen.queryByRole('button', { name: /Excluir selecionadas/ })).toBeNull();
    expect(screen.getByRole('checkbox', { name: 'Selecionar todas' })).not.toBeChecked();
  });

  it('cancelling the bulk delete keeps the games and the selection', async () => {
    save('Magnus', '1. e4 e5');
    renderView();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Selecionar Eu × Magnus' }));
    fireEvent.click(screen.getByRole('button', { name: 'Excluir selecionadas (1)' }));
    const dialog = await screen.findByRole('dialog', { name: 'Excluir 1 partida' });
    expect(dialog).toHaveTextContent('Excluir a partida selecionada e sua análise?');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(listGames()).toHaveLength(1);
    expect(screen.getByRole('checkbox', { name: 'Selecionar Eu × Magnus' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Excluir selecionadas (1)' })).toBeInTheDocument();
  });

  it('"select all" follows the filter, shows a partial selection, and clears when the filter changes', () => {
    const reviewed = save('Magnus', '1. e4 e5');
    save('Hikaru', '1. d4 d5');
    saveJSON(KEYS.index, { [reviewed.id]: { mistakes: [], accuracy: { white: 85.3, black: null }, counts: { white: { blunder: 2 }, black: { blunder: 0 } } } });
    renderView();

    const selectAll = () => screen.getByRole('checkbox', { name: 'Selecionar todas' });
    expect(selectAll()).not.toBeChecked();
    expect(selectAll()).not.toBePartiallyChecked();

    // One of two: partial.
    fireEvent.click(screen.getByRole('checkbox', { name: 'Selecionar Eu × Magnus' }));
    expect(selectAll()).toBePartiallyChecked();
    expect(screen.getByRole('button', { name: 'Excluir selecionadas (1)' })).toBeInTheDocument();
    // Both: checked; unchecking "all" empties the selection.
    fireEvent.click(screen.getByRole('checkbox', { name: 'Selecionar Eu × Hikaru' }));
    expect(selectAll()).toBeChecked();
    expect(screen.getByRole('button', { name: 'Excluir selecionadas (2)' })).toBeInTheDocument();
    fireEvent.click(selectAll());
    expect(screen.queryByRole('button', { name: /Excluir selecionadas/ })).toBeNull();
    expect(screen.getByRole('checkbox', { name: 'Selecionar Eu × Magnus' })).not.toBeChecked();

    // "All" means the games the filter shows.
    const filters = screen.getByRole('radiogroup', { name: 'Filtrar partidas' });
    fireEvent.click(within(filters).getByRole('radio', { name: 'Revisadas (1)' }));
    fireEvent.click(selectAll());
    expect(selectAll()).toBeChecked();
    expect(screen.getByRole('button', { name: 'Excluir selecionadas (1)' })).toBeInTheDocument();
    // A filter change drops the selection, so a hidden game is never deleted by surprise.
    fireEvent.click(within(filters).getByRole('radio', { name: 'Todas (2)' }));
    expect(screen.queryByRole('button', { name: /Excluir selecionadas/ })).toBeNull();
    expect(selectAll()).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Selecionar Eu × Magnus' })).not.toBeChecked();

    // "Clear selection" does the same by hand.
    fireEvent.click(selectAll());
    fireEvent.click(screen.getByRole('button', { name: 'Limpar seleção' }));
    expect(screen.queryByRole('button', { name: /Excluir selecionadas/ })).toBeNull();
    expect(selectAll()).not.toBeChecked();
  });

  it('deletes every game, analyses included, and keeps focus in the list', async () => {
    const reviewed = save('Magnus', '1. e4 e5');
    save('Hikaru', '1. d4 d5');
    localStorage.setItem(`zugzwang:review:analysis:${reviewed.id}`, '{}');
    localStorage.setItem(`zugzwang:review:draft:${reviewed.id}`, '{}');
    saveJSON(KEYS.index, { [reviewed.id]: { mistakes: [], accuracy: { white: 85.3, black: null }, counts: { white: { blunder: 2 }, black: { blunder: 0 } } } });
    renderView();

    const deleteAll = screen.getByRole('button', { name: 'Excluir todas' });
    deleteAll.focus();
    fireEvent.click(deleteAll);
    const dialog = await screen.findByRole('dialog', { name: 'Excluir todas as partidas' });
    expect(dialog).toHaveTextContent('Excluir todas as 2 partidas e suas análises? Isso não pode ser desfeito.');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Excluir 2 partidas' }));

    await waitFor(() => expect(screen.queryByText('Magnus')).toBeNull());
    expect(listGames()).toEqual([]);
    expect(localStorage.getItem(`zugzwang:review:analysis:${reviewed.id}`)).toBeNull();
    expect(localStorage.getItem(`zugzwang:review:draft:${reviewed.id}`)).toBeNull();
    expect(JSON.parse(localStorage.getItem('zugzwang:review:index') ?? 'null')).toEqual({});
    expect(within(list()).getByText('Nenhuma partida ainda.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Excluir todas' })).toBeNull();
    expect(getToast()?.message).toBe('2 partidas excluídas.');
    expect(list()).toHaveFocus();
  });

  it('"delete all" counts every game, not only the filtered ones', async () => {
    const reviewed = save('Magnus', '1. e4 e5');
    save('Hikaru', '1. d4 d5');
    saveJSON(KEYS.index, { [reviewed.id]: { mistakes: [], accuracy: { white: 85.3, black: null }, counts: { white: { blunder: 2 }, black: { blunder: 0 } } } });
    renderView();

    fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Filtrar partidas' })).getByRole('radio', { name: 'Revisadas (1)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Excluir todas' }));
    const dialog = await screen.findByRole('dialog', { name: 'Excluir todas as partidas' });
    expect(dialog).toHaveTextContent('Excluir todas as 2 partidas');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(listGames()).toHaveLength(2);
  });

  it('says when a filter has no games', () => {
    save('Magnus', '1. e4 e5');
    save('Hikaru', '1. d4 d5');
    renderView();

    const filters = screen.getByRole('radiogroup', { name: 'Filtrar partidas' });
    fireEvent.click(within(filters).getByRole('radio', { name: 'Revisadas (0)' }));
    expect(screen.getByText('Nenhuma partida neste filtro.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByRole('list')).toBeNull();
    expect(screen.queryByText('Magnus')).toBeNull();

    fireEvent.click(within(filters).getByRole('radio', { name: 'Todas (2)' }));
    expect(screen.queryByText('Nenhuma partida neste filtro.')).toBeNull();
    expect(screen.getByText('Magnus')).toBeInTheDocument();
    expect(screen.getByText('Hikaru')).toBeInTheDocument();
  });

  it.each([
    ['cards', false],
    ['table', true],
  ])('lists the review status in the %s with no separator in its text', (_layout, desktop) => {
    setMediaQuery(DESKTOP_QUERY, desktop);
    const game = save('Magnus', '1. e4 e5');
    saveJSON(KEYS.index, { [game.id]: { mistakes: [], accuracy: { white: 85.3, black: null }, counts: { white: { blunder: 2 }, black: { blunder: 0 } } } });
    renderView();

    // Each part carries its own hidden separator; a wrapped part is clipped so it never starts with one.
    const parts = [...screen.getByText('Revisada').parentElement!.children].map(spokenText);
    expect(parts).toEqual(['Revisada', '85,3%', '2 blunders']);
  });

  it.each([
    ['cards', false],
    ['table', true],
  ])('status separators are hidden from screen readers (%s)', (_layout, desktop) => {
    setMediaQuery(DESKTOP_QUERY, desktop);
    const game = save('Magnus', '1. e4 e5');
    saveJSON(KEYS.index, { [game.id]: { mistakes: [], accuracy: { white: 85.3, black: null }, counts: { white: { blunder: 2 }, black: { blunder: 0 } } } });
    renderView();

    const parts = [...screen.getByText('Revisada').parentElement!.children];
    expect(parts).toHaveLength(3);
    for (const part of parts) {
      const separator = part.firstElementChild;
      expect(separator).toHaveTextContent(/^·$/);
      expect(separator).toHaveAttribute('aria-hidden', 'true');
      // The marker the capture script's "labels whole" check accepts when a clipped line start hides it.
      expect(separator).toHaveAttribute('data-clip-separator');
    }
  });

  it.each([
    ['pt-BR', 'Ações'],
    ['en', 'Actions'],
  ] as const)('the actions column header has a name (%s)', (locale, name) => {
    setLocale(locale);
    setMediaQuery(DESKTOP_QUERY, true);
    save('Magnus', '1. e4 e5');
    renderView();

    const headers = screen.getAllByRole('columnheader');
    expect(headers.at(-1)).toHaveAccessibleName(name);
    expect(within(headers.at(-1)!).getByText(name)).toHaveClass('sr-only');
  });

  it('sets the colour from the list', () => {
    const game = save('Magnus', '1. e4 e5');
    // Only White's mistakes are saved, and there is no analysis to build Black's from.
    saveJSON(KEYS.index, { [game.id]: { mistakesOf: 'white', mistakes: [], chances: { white: [], black: [] }, accuracy: { white: 90, black: 80 }, counts: COUNTS, phaseMoves: {} } });
    renderView();

    const card = screen.getByText('Magnus').closest('li');
    if (!card) throw new Error('card not found');
    expect(within(card).getByRole('link', { name: /^Ver revisão/ })).toBeInTheDocument();
    const select = within(card).getByRole('combobox', { name: 'Sua cor nesta partida' });
    expect(select).toHaveValue('white');
    fireEvent.change(select, { target: { value: 'black' } });
    expect(getGame(game.id)?.playerColor).toBe('black');
    expect(screen.getByRole('combobox', { name: 'Sua cor nesta partida' })).toHaveValue('black');
    expect(screen.queryByRole('link', { name: /^Ver revisão/ })).toBeNull();
  });

  it('keeps only the chosen side\'s mistakes in the index', () => {
    const game = save('Magnus', '1. e4 e5', null);
    const mistake = (ply: number, color: Color) => ({ ply, color, classification: 'mistake', motifs: [], reasons: [], winAfter: 50 });
    saveJSON(KEYS.index, { [game.id]: { plies: 2, mistakes: [mistake(1, 'white'), mistake(2, 'black')], accuracy: {}, counts: COUNTS, phaseMoves: {} } });
    renderView();
    fireEvent.change(screen.getByRole('combobox', { name: 'Sua cor nesta partida' }), { target: { value: 'black' } });
    expect(loadIndex()[game.id]).toMatchObject({ mistakesOf: 'black', mistakes: [{ ply: 2 }] });
  });

  it('asks for usernames with a labelled field', () => {
    save('Magnus', '1. e4 e5', null);
    save('Hikaru', '1. d4 d5', null);
    renderView();

    expect(screen.getByText(/2 partidas estão sem a sua cor definida.*escolha a cor na lista\./)).toBeInTheDocument();
    const field = screen.getByRole('textbox', { name: 'Seus nomes de usuário' });
    fireEvent.change(field, { target: { value: 'Ninguém' } });
    fireEvent.click(screen.getByRole('button', { name: 'Detectar minha cor' }));
    expect(screen.getByRole('status')).toHaveTextContent('Nenhuma partida corresponde a esses nomes.');
    expect(field).toBeInTheDocument();

    fireEvent.change(field, { target: { value: 'Ninguém, Eu' } });
    fireEvent.click(screen.getByRole('button', { name: 'Detectar minha cor' }));
    expect(listGames().map((g) => g.playerColor)).toEqual(['white', 'white']);
    // Every game has a colour now, so the warning box is gone and its field with it…
    expect(screen.queryByRole('textbox', { name: 'Seus nomes de usuário' })).toBeNull();
    // …but the result outlives it, and focus does not fall back to the page.
    expect(screen.getByRole('status')).toHaveTextContent('Cor detectada em 2 partidas.');
    expect(list()).toHaveFocus();
  });

  it('clears the detection result when a colour is set by hand', () => {
    const game = save('Magnus', '1. e4 e5', null);
    renderView();

    fireEvent.change(screen.getByRole('textbox', { name: 'Seus nomes de usuário' }), { target: { value: 'Ninguém' } });
    fireEvent.click(screen.getByRole('button', { name: 'Detectar minha cor' }));
    expect(screen.getByRole('status')).toHaveTextContent('Nenhuma partida corresponde a esses nomes.');

    fireEvent.change(screen.getByRole('combobox', { name: 'Sua cor nesta partida' }), { target: { value: 'black' } });
    expect(getGame(game.id)?.playerColor).toBe('black');
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('offers to import or play when there are no games', () => {
    renderView();

    expect(screen.getByText('Nenhuma partida ainda.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Importar partidas' })).toHaveAttribute('href', '/review/import');
    expect(screen.getByRole('link', { name: 'Jogar contra o Stockfish' })).toHaveAttribute('href', '/play');
    expect(screen.queryByRole('radiogroup')).toBeNull();
  });
});
