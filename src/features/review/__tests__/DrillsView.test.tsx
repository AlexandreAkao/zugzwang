import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Chess } from 'chess.js';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BoardProps } from '../../../components/Board.tsx';
import { BOARD_ARROW, SQUARE_STYLES } from '../../../components/boardTheme.ts';
import type { Score } from '../../../engine/types';
import { setLocale, type Locale } from '../../../i18n/index.ts';
import { updateGame } from '../../../lib/games.ts';
import { REDUCED_MOTION_QUERY } from '../../../lib/useMediaQuery.ts';
import { expectHeadingOrder } from '../../../test/headings.ts';
import { setMediaQuery } from '../../../test/matchMedia.ts';
import { loadDrillStates, puzzleId, recordDrillResult } from '../drills.ts';
import DrillsView from '../DrillsView.tsx';
import InsightsView from '../InsightsView.tsx';
import ReviewPage from '../ReviewPage.tsx';
import { DRILLS } from '../messages.ts';
import { loadJSON, saveJSON } from '../../../lib/storage.ts';
import { KEYS, loadIndex } from '../store.ts';
import { seedChances, seedMistakes } from './testUtils.ts';

// The props of the latest board render, so tests can play moves and read the marks. The button
// plays e2–e4 the way a click-and-drop would, without a promotion.
const board = vi.hoisted(() => ({ props: null as BoardProps | null }));

vi.mock('../../../components/Board.tsx', () => ({
  Board: (props: BoardProps) => {
    board.props = props;
    return <button onClick={() => props.onMove?.({ from: 'e2', to: 'e4' })}>e4</button>;
  },
}));

// Each engine check waits until the test settles it.
const engine = vi.hoisted(() => ({
  pending: [] as { resolve: (score: Score) => void; reject: (error: Error) => void }[],
}));

vi.mock('../../../engine/index.ts', () => ({
  getEngine: () => ({
    analyze: () =>
      new Promise((resolve, reject) => {
        engine.pending.push({ resolve: (score) => resolve({ lines: [{ score }] }), reject });
      }),
  }),
}));

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const LOSING: Score = { type: 'cp', value: -400 };

const props = () => board.props!;
const live = () => document.querySelector('[aria-live="polite"]')!;
const after = (from: string, to: string) => new Chess(START).move({ from, to }).after;
const drill = () => Object.values(loadDrillStates())[0];

/** Plays a move on the board as a drop would, returning whether the page accepted it. */
function play(from: string, to: string): boolean {
  let accepted = false;
  act(() => {
    accepted = props().onMove!({ from, to });
  });
  return accepted;
}

/** Settles the oldest engine check with `score` as the position's evaluation. */
async function resolve(score: Score) {
  await act(async () => engine.pending.shift()!.resolve(score));
}

function renderDrills(path = '/review/train') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <DrillsView />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  localStorage.clear();
  engine.pending = [];
});
afterEach(cleanup);

describe('wrong moves', () => {
  it.each([
    ['pt-BR', false],
    ['en', false],
    ['pt-BR', true],
    ['en', true],
  ] as const)('keeps the move while checking and returns the board after a wrong one (%s, reduced motion: %s)', async (locale: Locale, reduced) => {
    setLocale(locale);
    setMediaQuery(REDUCED_MOTION_QUERY, reduced);
    const m = DRILLS[locale];
    seedMistakes(1);
    renderDrills();
    const region = live();

    expect(play('a2', 'a3')).toBe(true);
    expect(props().fen).toBe(after('a2', 'a3'));
    expect(props().interactive).toBe(false);
    expect(region).toHaveTextContent(m.checkingTitle('a3'));
    await resolve(LOSING);
    expect(props().fen).toBe(START);
    expect(props().interactive).toBe(true);
    expect(props().lastMove).toBeNull();
    expect(props().arrows).toEqual([{ from: 'a2', to: 'a3', color: BOARD_ARROW.danger }]);
    expect(region).toHaveTextContent(m.wrongTitle('a3'));
    expect(region).not.toHaveTextContent('e4');
    expect(drill()).toMatchObject({ box: 0, attempts: 1, successes: 0, lastResult: 'fail' });
    const firstError = loadDrillStates();

    // The same wrong move again: read out again, recorded once.
    let previous = region.firstChild;
    expect(play('a2', 'a3')).toBe(true);
    await resolve(LOSING);
    expect(region.firstChild).not.toBe(previous);
    expect(region).toHaveTextContent(m.wrongTitle('a3'));
    expect(loadDrillStates()).toEqual(firstError);

    // The move from the game is turned down at once, without leaving the position.
    previous = region.firstChild;
    expect(play('d2', 'd4')).toBe(false);
    expect(props().fen).toBe(START);
    expect(props().interactive).toBe(true);
    expect(props().arrows).toEqual([{ from: 'd2', to: 'd4', color: BOARD_ARROW.danger }]);
    expect(region.firstChild).not.toBe(previous);
    expect(region).toHaveTextContent(m.wrongTitle('d4'));
    expect(region).toHaveTextContent(m.wrongPlayed);
    expect(region).not.toHaveTextContent('e4');
    expect(loadDrillStates()).toEqual(firstError);

    // The right move straight away, with nothing clicked in between.
    expect(play('e2', 'e4')).toBe(true);
    expect(props().fen).toBe(after('e2', 'e4'));
    expect(props().arrows).toEqual([]);
    expect(region).toHaveTextContent(m.fbBest('e4'));
    expect(loadDrillStates()).toEqual(firstError);
    expect(screen.queryByRole('button', { name: /Tentar de novo|Try again/ })).toBeNull();
  });

  it('counts a move the engine could not check as an error', async () => {
    seedMistakes(1);
    renderDrills();
    play('a2', 'a3');
    await act(async () => engine.pending.shift()!.reject(new Error('engine failed')));
    expect(props().fen).toBe(START);
    expect(props().interactive).toBe(true);
    expect(live()).toHaveTextContent(DRILLS['pt-BR'].wrongTitle('a3'));
    expect(live()).toHaveTextContent(DRILLS['pt-BR'].fbTryAnother);
    expect(drill()).toMatchObject({ attempts: 1, lastResult: 'fail' });
  });

  it('accepts a move the engine rates as good as the best one', async () => {
    seedMistakes(1);
    renderDrills();
    play('a2', 'a3');
    await resolve({ type: 'cp', value: 0 });
    expect(props().fen).toBe(after('a2', 'a3'));
    expect(props().lastMove).toMatchObject({ from: 'a2', to: 'a3' });
    expect(props().interactive).toBe(false);
    expect(live()).toHaveTextContent(DRILLS['pt-BR'].fbAlsoGood('a3', 'e4'));
    expect(drill()).toMatchObject({ box: 1, attempts: 1, successes: 1 });
  });
});

it('ignores an engine answer that arrives after leaving', async () => {
  seedMistakes(4, true);
  renderDrills('/review/train?phase=endgame');
  expect(play('a2', 'a3')).toBe(true);
  expect(props().interactive).toBe(false);
  fireEvent.click(screen.getByRole('link', { name: 'Limpar filtros' }));
  await resolve(LOSING);
  expect(Object.values(loadDrillStates()).every((s) => s.attempts === 0)).toBe(true);
  expect(props().fen).toBe(START);
  expect(props().interactive).toBe(true);
  expect(props().arrows).toEqual([]);
  expect(live()).toHaveTextContent(DRILLS['pt-BR'].findBest);
});

it('keeps the live region from one puzzle to the next', () => {
  seedMistakes(2);
  renderDrills();
  const region = live();
  expect(region).toHaveTextContent('Brancas jogam — lance 1.');
  play('e2', 'e4');
  fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));
  expect(live()).toBe(region);
  expect(region).toHaveTextContent('Brancas jogam — lance 2.');
  expect(props().fen).toBe(START);
  expect(props().interactive).toBe(true);
});

it('shows hint and solution only on request', () => {
  const m = DRILLS['pt-BR'];
  const game = seedMistakes(3);
  const state = (ply: number) => loadDrillStates()[puzzleId(game.id, ply)];
  renderDrills();

  // A hint marks the piece to move, and solving after it moves no box forward.
  expect(props().squareStyles).toBeUndefined();
  fireEvent.click(screen.getByRole('button', { name: 'Dica' }));
  expect(props().squareStyles).toEqual({ e2: SQUARE_STYLES.hint });
  expect(screen.getByText(m.hintText)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Dica' })).toBeDisabled();
  play('e2', 'e4');
  expect(state(1)).toMatchObject({ box: 0, attempts: 1, successes: 1 });
  fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));

  // A wrong move takes the ring away and the hint can be asked for again.
  fireEvent.click(screen.getByRole('button', { name: 'Dica' }));
  expect(props().squareStyles).toEqual({ e2: SQUARE_STYLES.hint });
  play('d2', 'd4');
  expect(props().squareStyles).toBeUndefined();
  expect(screen.getByRole('button', { name: 'Dica' })).toBeEnabled();
  play('e2', 'e4');
  fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));

  // The solution is drawn only on request, and counts as a failure.
  expect(props().arrows).toEqual([]);
  expect(document.body).not.toHaveTextContent(m.solution.trim());
  fireEvent.click(screen.getByRole('button', { name: 'Ver solução' }));
  expect(props().arrows).toEqual([{ from: 'e2', to: 'e4', color: BOARD_ARROW.success }]);
  expect(props().interactive).toBe(false);
  expect(state(5)).toMatchObject({ box: 0, attempts: 1, successes: 0, lastResult: 'fail' });
  expect(live()).toHaveTextContent(m.solutionShown);
  expect(live()).toHaveTextContent('e4');
});

it('shows the number of new drills held for later days', () => {
  seedMistakes(13);
  renderDrills();
  expect(screen.getByText(/3 exercícios novos para os próximos dias/)).toBeInTheDocument();
  expect(screen.getByText('Faltam 10 exercícios nesta sessão.')).toBeInTheDocument();
});

it('records a hinted solution without a promotion', () => {
  seedMistakes(1);
  renderDrills();
  fireEvent.click(screen.getByRole('button', { name: /Dica/ }));
  fireEvent.click(screen.getByRole('button', { name: 'e4' }));
  expect(drill()).toMatchObject({ box: 0, successes: 1, attempts: 1 });
});

it.each([
  ['motif=hanging_piece', 'Pendurou peça', 2],
  ['phase=endgame&motif=bogus', 'Final', 1],
  ['motif=material_loss&phase=opening', 'Perdeu material · Abertura', 1],
])('filters the queue and stats for %s and resets both when cleared', (query, label, count) => {
  seedMistakes(4, true);
  renderDrills('/review/train?' + query);
  expect(screen.getByText(label)).toBeInTheDocument();
  expect(screen.queryByText(DRILLS['pt-BR'].subtitle)).toBeNull();
  expect(screen.getByText('0/' + count)).toBeInTheDocument();
  expect(screen.getByText(new RegExp('Faltam ' + count + ' exercício'))).toBeInTheDocument();
  fireEvent.click(screen.getByRole('link', { name: 'Limpar filtros' }));
  expect(screen.getByText(DRILLS['pt-BR'].subtitle)).toBeInTheDocument();
  expect(screen.getByText('0/3')).toBeInTheDocument();
  expect(screen.getByText(/Faltam 3 exercícios/)).toBeInTheDocument();
});

it('ignores unknown keys including inherited properties', () => {
  seedMistakes(4, true);
  renderDrills('/review/train?motif=constructor&phase=unknown');
  expect(screen.queryByText('Limpar filtros')).toBeNull();
  expect(screen.getByText('0/3')).toBeInTheDocument();
});

it('shows an empty filter result and a way back', () => {
  seedMistakes(1);
  renderDrills('/review/train?phase=endgame');
  expect(screen.getByText('Nenhum exercício corresponde aos filtros.')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Limpar filtros' })).toHaveAttribute('href', '/review/train');
});

it('points to games and import when there is nothing to train', () => {
  renderDrills();
  expect(screen.getByText('Ainda não há exercícios.')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Minhas partidas' })).toHaveAttribute('href', '/review');
  expect(screen.getByRole('link', { name: 'Importar partidas' })).toHaveAttribute('href', '/review/import');
  expect(screen.getByText('Para hoje')).toBeInTheDocument();
});

it('shows the next review once everything is done', () => {
  seedMistakes(1);
  renderDrills();
  play('e2', 'e4');
  cleanup();
  renderDrills();
  expect(screen.getByText('Tudo em dia!')).toBeInTheDocument();
  expect(screen.getByText(/Próxima revisão/)).toBeInTheDocument();
});

it('links phases and motifs to personal drills, keeping tactics even without matching drills', () => {
  seedMistakes(4, true);
  render(<MemoryRouter><InsightsView /></MemoryRouter>);
  const links = screen.getAllByRole('link', { name: /Refazer/ });
  expect(links.map((a) => a.getAttribute('href')).sort()).toEqual([
    '/review/train?motif=hanging_piece', '/review/train?motif=material_loss',
    '/review/train?phase=endgame', '/review/train?phase=opening',
  ]);
  expect(screen.getAllByText('Refazer meus 2 erros deste tipo')).toHaveLength(3);
  expect(screen.getByText('Refazer meu erro deste tipo')).toHaveAttribute('href', '/review/train?phase=endgame');
  expect(document.querySelector('a[href="/tactics?theme=hangingPiece"]')).toBeInTheDocument();
  expect(document.querySelector('a[href="/tactics?theme=fork"]')).toBeInTheDocument();
});

it('shares the daily limit across filters and leaves unrelated review dates out', () => {
  seedMistakes(4, true);
  for (let i = 0; i < 10; i++) recordDrillResult('other:' + i, true);
  renderDrills('/review/train?phase=endgame');
  expect(screen.getByText(/1 exercício novo para os próximos dias/)).toBeInTheDocument();
  expect(screen.queryByText(/Próxima revisão/)).toBeNull();
});

it('cannot introduce an eleventh drill by skipping and switching filters', () => {
  seedMistakes(14, true);
  const view = renderDrills('/review/train?phase=opening');
  for (let i = 0; i < 10; i++) fireEvent.click(screen.getByRole('button', { name: 'Pular' }));
  view.unmount();
  renderDrills('/review/train?phase=endgame');
  expect(screen.getByText(/1 exercício novo para os próximos dias/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('link', { name: 'Limpar filtros' }));
  expect(screen.getByText('Faltam 10 exercícios nesta sessão.')).toBeInTheDocument();
  expect(Object.values(loadDrillStates()).every((s) => s.attempts === 0)).toBe(true);
});

describe('a drill that answers a mistake by the opponent', () => {
  // 2... Qh4 hangs the queen; the user played 3. d4 instead of taking it.
  const PGN = '1. e4 e5 2. Nf3 Qh4 3. d4 *';
  const FEN = 'rnb1kbnr/pppp1ppp/8/4p3/4P2q/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';

  function seedHangingQueen(pgn = PGN, chance = true) {
    const game = seedMistakes(1);
    updateGame(game.id, { pgn });
    const index = loadIndex();
    const entry = index[game.id];
    Object.assign(entry.mistakes[0], { ply: 5, moveNumber: 3, fenBefore: FEN, bestMove: 'f3h4', bestSan: 'Nxh4', bestLineSan: ['Nxh4'], goodMoves: ['f3h4'] });
    entry.chances = { white: chance ? [{ ply: 4, kind: 'material', taken: false }] : [], black: [] };
    saveJSON(KEYS.index, index);
  }

  it('shows the move, asks what it left and marks it on the board', () => {
    seedHangingQueen();
    renderDrills();
    expect(screen.getByText('O adversário jogou 2... ♕h4')).toBeInTheDocument();
    expect(screen.getByText('O que esse lance deixou? Brancas jogam.')).toBeInTheDocument();
    expect(live()).toHaveTextContent('O adversário jogou 2... Qh4. O que esse lance deixou? Brancas jogam.');
    expect(props()).toMatchObject({ fen: FEN, lastMove: { from: 'd8', to: 'h4' }, arrows: [] });

    // Still marked next to a wrong answer and the hint; the accepted move replaces it.
    expect(play('d2', 'd4')).toBe(false);
    expect(props()).toMatchObject({ lastMove: { from: 'd8', to: 'h4' }, arrows: [{ from: 'd2', to: 'd4', color: BOARD_ARROW.danger }] });
    fireEvent.click(screen.getByRole('button', { name: 'Dica' }));
    expect(screen.getByText('O adversário jogou 2... ♕h4')).toBeInTheDocument();
    expect(screen.getByText('A peça destacada é a que deve se mover.')).toBeInTheDocument();
    expect(play('f3', 'h4')).toBe(true);
    expect(props().lastMove).toMatchObject({ from: 'f3', to: 'h4' });
  });

  it('reads in English', () => {
    setLocale('en');
    seedHangingQueen();
    renderDrills();
    expect(screen.getByText('Your opponent played 2... ♕h4')).toBeInTheDocument();
    expect(live()).toHaveTextContent('Your opponent played 2... Qh4. What did that move leave you? White to play.');
  });

  it.each([
    ['the game cannot be read', 'not a game', true],
    ['the game ends before it', '1. e4 *', true],
    ['there was no chance', PGN, false],
  ])('asks for the best move as usual when %s', (_, pgn, chance) => {
    seedHangingQueen(pgn, chance);
    renderDrills();
    expect(screen.getByText('Encontre o melhor lance')).toBeInTheDocument();
    expect(screen.queryByText(/O adversário jogou/)).toBeNull();
    expect(props().lastMove).toBeNull();
    expect(play('f3', 'h4')).toBe(true);
  });
});

it('trains the chances of one kind, until the filter is cleared', () => {
  seedChances(['mate', 'material', 'mate']);
  renderDrills('/review/train?chance=mate');
  expect(screen.getByText('Erros do adversário: mate')).toBeInTheDocument();
  expect(screen.getByText('Faltam 2 exercícios nesta sessão.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('link', { name: 'Limpar filtros' }));
  expect(screen.getByText('Faltam 4 exercícios nesta sessão.')).toBeInTheDocument();
  cleanup();
  renderDrills('/review/train?chance=toString');
  expect(screen.queryByText(/Erros do adversário/)).toBeNull();
  expect(screen.getByText('Faltam 4 exercícios nesta sessão.')).toBeInTheDocument();
});

describe('headings under the games page', () => {
  function renderPage(path: string) {
    return render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/review/*" element={<ReviewPage />} />
        </Routes>
      </MemoryRouter>,
    );
  }

  it('keeps heading levels in order when no drill matches the filters', () => {
    seedMistakes(1);
    renderPage('/review/train?phase=endgame');
    expect(screen.getByRole('heading', { level: 2, name: 'Nenhum exercício corresponde aos filtros.' })).toBeInTheDocument();
    expectHeadingOrder();
  });

  it('keeps heading levels in order once every drill is done', () => {
    seedMistakes(1);
    renderPage('/review/train');
    play('e2', 'e4');
    cleanup();
    renderPage('/review/train');
    expect(screen.getByRole('heading', { level: 2, name: 'Tudo em dia!' })).toBeInTheDocument();
    expectHeadingOrder();
  });
});

describe('the solved puzzle', () => {
  it('shows the rated loss next to the class', () => {
    setLocale('pt-BR');
    const game = seedMistakes(1);
    // winLoss 12 is the objective loss; the class on the card comes from the rating curve, so the number does too.
    const index = loadJSON<Record<string, { mistakes: { ratedWinLoss?: number }[] }>>(KEYS.index, {});
    index[game.id].mistakes[0].ratedWinLoss = 6;
    saveJSON(KEYS.index, index);
    renderDrills();

    expect(play('e2', 'e4')).toBe(true);
    expect(screen.getByText('−6% de chance de vitória')).toBeInTheDocument();
    expect(screen.queryByText('−12% de chance de vitória')).toBeNull();
  });

  it('never rounds the loss up across the band of its class', () => {
    setLocale('pt-BR');
    const game = seedMistakes(1);
    // A Mistake 0.05 short of the Blunder band must not read as 15.
    const index = loadJSON<Record<string, { mistakes: { ratedWinLoss?: number }[] }>>(KEYS.index, {});
    index[game.id].mistakes[0].ratedWinLoss = 14.95;
    saveJSON(KEYS.index, index);
    renderDrills();

    expect(play('e2', 'e4')).toBe(true);
    expect(screen.getByText('−14% de chance de vitória')).toBeInTheDocument();
    expect(screen.queryByText('−15% de chance de vitória')).toBeNull();
  });
});
