import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BOARD_ARROW } from '../../../components/boardTheme.ts';
import { msg, setLocale } from '../../../i18n/index.ts';
import { paths } from '../../../lib/paths.ts';
import { saveGame, updateGame } from '../../../lib/games.ts';
import { saveJSON } from '../../../lib/storage.ts';
import { DESKTOP_QUERY, TABLET_QUERY } from '../../../lib/useMediaQuery.ts';
import { setMediaQuery } from '../../../test/matchMedia.ts';
import type { TrendPoint } from '../insights.ts';
import InsightsView from '../InsightsView.tsx';
import { CLASS_COLOR, LABELS } from '../labels.ts';
import { KEYS, loadIndex } from '../store.ts';
import { TrendChart } from '../TrendChart.tsx';
import { MOVE_CLASSES } from '../types.ts';
import { expectNoCardInCard } from '../../../test/cards.ts';
import { seedChances, seedMistakes } from './testUtils.ts';

type BoardProps = { arrows?: { from: string; to: string; color: string }[]; interactive?: boolean };
const boards: BoardProps[] = [];

vi.mock('../../../components/Board.tsx', () => ({
  Board: (props: BoardProps) => {
    boards.push(props);
    return <div data-testid="board" />;
  },
}));

const l = msg(LABELS, 'pt-BR');

function renderView() {
  return render(
    <MemoryRouter>
      <InsightsView />
    </MemoryRouter>,
  );
}

/** The fill of a kit progress bar named `name`, with its value. */
function bar(name: string) {
  const el = screen.getByRole('progressbar', { name });
  return { now: Number(el.getAttribute('aria-valuenow')), fill: el.firstElementChild?.className ?? '' };
}

beforeEach(() => {
  localStorage.clear();
  boards.length = 0;
});

afterEach(cleanup);

describe('InsightsView', () => {
  it('draws the insights with the kit', () => {
    const game = seedMistakes(4, true);
    const seeded = loadIndex();
    // First an index entry without class counts, as older reviews saved them.
    saveJSON(KEYS.index, { [game.id]: { ...seeded[game.id], counts: {} } });
    const view = renderView();

    // Serious errors per 100 moves: 2 mistakes in 2 opening moves, none in the middlegame's one.
    expect(bar(l.phase.opening)).toMatchObject({ now: 100, fill: expect.stringContaining('bg-danger') });
    expect(bar(l.phase.middlegame)).toMatchObject({ now: 0, fill: expect.stringContaining('bg-danger') });
    for (const motif of ['hanging_piece', 'material_loss', 'missed_tactic'] as const) {
      expect(bar(l.motif[motif]).fill).toContain('bg-warning');
    }
    expect(bar(l.piece.p).fill).toContain('bg-info');
    for (const c of MOVE_CLASSES.filter((c) => c !== 'forced')) {
      expect(screen.getByTestId(`class-count-${c}`)).toBeInTheDocument();
    }
    expect(screen.queryByTestId('class-count-forced')).toBeNull();
    // No class counts saved yet: no weakness to show.
    expect(screen.queryByText('Seu principal ponto fraco')).toBeNull();

    // Worst positions: read-only boards, the played move in its class colour and the best in green.
    expect(boards.length).toBeGreaterThan(0);
    expect(boards[0]).toMatchObject({
      interactive: false,
      arrows: [
        { from: 'd2', to: 'd4', color: CLASS_COLOR.mistake },
        { from: 'e2', to: 'e4', color: BOARD_ARROW.success },
      ],
    });
    view.unmount();

    // Then the counts seedMistakes saved: three mistakes and an inaccuracy.
    saveJSON(KEYS.index, seeded);
    renderView();

    const weakness = screen.getByText('Seu principal ponto fraco').closest('section');
    expect(weakness).toHaveClass('border-l-danger');
    expect(weakness).toHaveTextContent('Erros na abertura');
    // No card with a border inside another.
    expectNoCardInCard(document.body);
    expect(screen.getByRole('heading', { level: 2, name: /Piores posições/ }).closest('section')).not.toHaveClass('border');
  });

  it('shows the rated loss next to the class and the objective one the list is sorted by', () => {
    const game = seedMistakes(2);
    const seeded = loadIndex();
    const [first, second] = seeded[game.id].mistakes;
    saveJSON(KEYS.index, {
      [game.id]: {
        ...seeded[game.id],
        mistakes: [
          { ...first, winLoss: 21.7, ratedWinLoss: 13.0 },
          { ...second, winLoss: 17.4, ratedWinLoss: undefined },
        ],
      },
    });
    renderView();
    const worst = screen.getByRole('heading', { level: 2, name: /Piores posições/ }).closest('section')!;
    expect(worst).toHaveTextContent('Ordenadas pela perda objetiva');
    // Sorted by the objective loss: 21.7 before 17.4.
    const [rated, unrated] = within(worst).getAllByRole('listitem');
    // A rated game: its loss at the player's level next to the class, and the objective loss in grey.
    expect(rated).toHaveTextContent('−13% no seu nível · −21% objetiva');
    // A game without ratings has one scale: a single number, no labels.
    expect(unrated).toHaveTextContent('−17%');
    expect(unrated).not.toHaveTextContent(/no seu nível|objetiva/);
  });

  it('a rated loss that reads the same as the objective one shows a single number', () => {
    const game = seedMistakes(1);
    const seeded = loadIndex();
    const [first] = seeded[game.id].mistakes;
    saveJSON(KEYS.index, { [game.id]: { ...seeded[game.id], mistakes: [{ ...first, winLoss: 21.7, ratedWinLoss: 21.2 }] } });
    renderView();
    const worst = screen.getByRole('heading', { level: 2, name: /Piores posições/ }).closest('section')!;
    const [card] = within(worst).getAllByRole('listitem');
    expect(card).toHaveTextContent('−21%');
    expect(card).not.toHaveTextContent(/no seu nível|objetiva/);
  });

  it('labels both losses in English too', () => {
    setLocale('en');
    const game = seedMistakes(1);
    const seeded = loadIndex();
    const [first] = seeded[game.id].mistakes;
    saveJSON(KEYS.index, { [game.id]: { ...seeded[game.id], mistakes: [{ ...first, winLoss: 21.7, ratedWinLoss: 13.0 }] } });
    renderView();
    const text = document.body.textContent ?? '';
    expect(text).toContain('Sorted by the objective drop');
    expect(text).toContain('−13% at your level');
    expect(text).toContain('−21% objective');
  });

  it('never rounds the loss in the worst positions up across the band of its class', () => {
    const game = seedMistakes(1);
    const seeded = loadIndex();
    const [first] = seeded[game.id].mistakes;
    // A Mistake 0.05 short of the Blunder band must not read as 15.
    saveJSON(KEYS.index, { [game.id]: { ...seeded[game.id], mistakes: [{ ...first, winLoss: 21.7, ratedWinLoss: 14.95 }] } });
    renderView();
    const text = document.body.textContent ?? '';
    expect(text).toContain('−14%');
    expect(text).not.toContain('−15%');
  });

  describe("the opponent's mistakes", () => {
    const card = () => screen.queryByRole('heading', { name: 'Erros do adversário' })?.closest('section') ?? null;

    it('says how many were punished and trains the ones that got away, the most common kind first', () => {
      seedChances(['mate', 'material', 'mate'], 2);
      renderView();
      expect(card()).toHaveTextContent('Você puniu 2 de 5 (40%)');
      expect(card()).toHaveTextContent('Deixou passar 3');
      const rows = within(card()!).getAllByRole('listitem');
      expect(rows.map((r) => within(r).getByRole('link').getAttribute('href'))).toEqual([
        '/review/train?chance=mate',
        '/review/train?chance=material',
      ]);
      expect(rows.map((r) => r.textContent)).toEqual(['Mate2Treinar', 'Peça ou material1Treinar']);
      expect(within(rows[0]).getByRole('link', { name: 'Treinar: Mate' })).toBeInTheDocument();
    });

    it('gives no percentage for fewer than five', () => {
      seedChances(['other'], 3);
      renderView();
      expect(card()).toHaveTextContent('Você puniu 3 de 4');
      expect(card()).not.toHaveTextContent('%');
    });

    it('lists nothing to train when all were punished, and is absent without any', () => {
      seedChances([], 2);
      const view = renderView();
      expect(card()).toHaveTextContent('Você puniu 2 de 2');
      expect(card()).not.toHaveTextContent('Deixou passar');
      expect(within(card()!).queryByRole('link')).toBeNull();
      view.unmount();
      localStorage.clear();
      seedMistakes(2);
      renderView();
      expect(card()).toBeNull();
    });

    it('reads in English', () => {
      setLocale('en');
      seedChances(['material'], 4);
      renderView();
      const en = screen.getByRole('heading', { name: 'Your opponents’ mistakes' }).closest('section')!;
      expect(en).toHaveTextContent('You punished 4 of 5 (80%)');
      expect(within(en).getByRole('link', { name: 'Train: Piece or material' })).toBeInTheDocument();
    });
  });

  describe('games against the bot', () => {
    it('are named as left out', () => {
      seedMistakes(1);
      const bot = saveGame({ pgn: '1. c4 *', white: 'Você', black: 'Stockfish nível 3', result: '*', playerColor: 'white', source: 'bot', playedAt: null })!;
      const index = loadIndex();
      saveJSON(KEYS.index, { ...index, [bot.id]: Object.values(index)[0] });
      renderView();
      expect(within(screen.getByRole('group', { name: 'Partidas revisadas' })).getByText('1')).toBeInTheDocument();
      expect(screen.getByText('Estatísticas dos seus lances (apenas a sua cor) nas partidas revisadas contra pessoas.')).toBeInTheDocument();
      expect(screen.getByText('1 partida contra o Stockfish não entra aqui. Seus erros nela continuam no treino.')).toBeInTheDocument();
    });

    it('leave the buttons in step with the figures beside them', () => {
      const game = seedMistakes(2);
      const bot = saveGame({ pgn: '1. c4 *', white: 'Você', black: 'Stockfish nível 3', result: '*', playerColor: 'white', source: 'bot', playedAt: null })!;
      saveJSON(KEYS.index, { ...loadIndex(), [bot.id]: loadIndex()[game.id] });
      renderView();
      const row = screen.getByRole('progressbar', { name: l.motif.hanging_piece }).closest('li')!;
      expect(row).toHaveTextContent('2× em 1 partida');
      expect(within(row).getByRole('link', { name: 'Refazer meus 2 erros deste tipo' })).toBeInTheDocument();
    });

    it('are named next to the games without a color when nothing counts', () => {
      const game = seedMistakes(1);
      updateGame(game.id, { playerColor: null });
      const bot = saveGame({ pgn: '1. c4 *', white: 'Você', black: 'Stockfish nível 3', result: '*', playerColor: 'white', source: 'bot', playedAt: null })!;
      saveJSON(KEYS.index, { ...loadIndex(), [bot.id]: loadIndex()[game.id] });
      renderView();
      expect(screen.getByText('1 partida revisada está sem a sua cor definida e não entra nas estatísticas.')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Nenhuma partida revisada entra nas estatísticas ainda.' })).toBeInTheDocument();
      expect(screen.getByText('1 partida contra o Stockfish não entra aqui. Seus erros nela continuam no treino.')).toBeInTheDocument();
      expect(screen.queryByText('Ainda não há partidas revisadas com a sua cor definida.')).toBeNull();
    });

    it('explain the empty page when there is nothing else', () => {
      const game = seedMistakes(2);
      updateGame(game.id, { source: 'bot' });
      renderView();
      expect(screen.getByRole('heading', { name: 'Só há partidas revisadas contra o Stockfish.' })).toBeInTheDocument();
      expect(screen.getByText(/contam só as partidas contra pessoas/)).toBeInTheDocument();
      expect(screen.queryByText(/NaN/)).toBeNull();
      expect(screen.queryByText('Ainda não há partidas revisadas com a sua cor definida.')).toBeNull();
      // Their mistakes can still be trained.
      expect(screen.queryByText('Partidas revisadas')).toBeNull();
    });
  });

  /** Adds a won, mistake-free Italian game to the review index `seedMistakes` saved: a second opening. */
  function seedItalian() {
    const game = saveGame({
      pgn: '1. e4 e5 2. Nf3 Nc6 3. Bc4 *', white: 'Eu', black: 'Bia', result: '1-0', playerColor: 'white',
      source: 'pgn', playedAt: null, opening: 'Italian Game',
    })!;
    saveJSON(KEYS.index, {
      ...loadIndex(),
      [game.id]: { mistakes: [], counts: {}, phaseMoves: { white: { opening: 3, middlegame: 0, endgame: 0 } }, accuracy: {} },
    });
  }

  it('lists the openings as cards on a phone', () => {
    seedMistakes(4, true);
    seedItalian();
    setMediaQuery(DESKTOP_QUERY, false);
    const phone = renderView();

    const section = () => screen.getByRole('heading', { level: 2, name: 'Por abertura' }).closest('section')!;
    expect(section().querySelector('table')).toBeNull();
    const items = within(section()).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    // Sorted by serious errors: the unknown opening's 3 mistakes first, then the clean Italian game.
    expect(items[0]).toHaveTextContent('Abertura desconhecida');
    expect(items[1]).toHaveTextContent('Abertura Italiana');
    expect(within(section()).getAllByText('Erros graves/part.')).toHaveLength(2);
    for (const label of ['Partidas', 'V/E/D', 'Precisão']) {
      expect(within(section()).getAllByText(label)).toHaveLength(2);
    }
    expect(within(items[1]).getByRole('link')).toHaveAttribute('href', paths.opening('italian'));
    expect(within(items[1]).getByText('1/0/0')).toBeInTheDocument();
    // From one serious error per game the figure is in danger, as in the table.
    expect(within(items[0]).getByText('3,0')).toHaveClass('text-danger-text');
    expect(within(items[1]).getByText('0,0')).not.toHaveClass('text-danger-text');
    for (const value of [within(items[0]).getByText('3,0'), within(items[1]).getByText('1/0/0')]) {
      expect(value).toHaveClass('tabular-nums');
    }
    phone.unmount();

    setMediaQuery(DESKTOP_QUERY, true);
    renderView();
    const table = section().querySelector('table');
    expect(table).not.toBeNull();
    expect(within(table!).getAllByRole('columnheader').map((th) => th.textContent)).toEqual([
      'Abertura',
      'Partidas',
      'V/E/D',
      'Precisão',
      'Erros graves/part.',
    ]);
    expect(within(section()).queryByRole('listitem')).toBeNull();
  });

  it('explains serious errors in a visible note instead of a tooltip', () => {
    seedMistakes(4, true);
    seedItalian();
    const note = 'Erros graves por partida: erros, chances perdidas e blunders somados, divididos pelo número de partidas.';
    const section = () => screen.getByRole('heading', { level: 2, name: 'Por abertura' }).closest('section')!;
    for (const desktop of [true, false]) {
      setMediaQuery(DESKTOP_QUERY, desktop);
      const view = renderView();
      // Under the table on desktop, under the cards on a phone.
      const shown = within(section()).getByText(note);
      expect(shown).toHaveClass('mt-3', 'text-xs', 'text-fg-muted');
      expect(shown.previousElementSibling?.matches(desktop ? 'div:has(> table)' : 'ul')).toBe(true);
      // No column header or figure label leans on a tooltip, which a tap never opens.
      expect(section().querySelectorAll('th[title], dt[title]')).toHaveLength(0);
      view.unmount();
    }
  });

  /** The x where the axis labels end, i.e. the room they have left of it. */
  const axisLabelRoom = (svg: Element) => Math.min(...[...svg.querySelectorAll('text')].map((t) => Number(t.getAttribute('x'))));

  it('names every game in the trend and fits the phone', () => {
    const points: TrendPoint[] = [
      { gameId: 'g1', date: '2024-03-05', accuracy: 81.25, opponent: 'Ana', result: 'win' },
      { gameId: 'g2', date: '2024-03-06', accuracy: 64.5, opponent: 'Bia', result: 'loss' },
      { gameId: 'g3', date: '2024-03-07', accuracy: 72, opponent: 'Caio', result: 'draw' },
    ];
    const chart = (desktop: boolean) => {
      setMediaQuery(DESKTOP_QUERY, desktop);
      return render(
        <MemoryRouter>
          <TrendChart points={points} />
        </MemoryRouter>,
      );
    };

    const phone = chart(false);
    const links = screen.getAllByRole('link');
    expect(links.map((a) => a.getAttribute('aria-label'))).toEqual([
      '05/03/2024 vs Ana: 81,3%',
      '06/03/2024 vs Bia: 64,5%',
      '07/03/2024 vs Caio: 72,0%',
    ]);
    expect(screen.getByRole('link', { name: '06/03/2024 vs Bia: 64,5%' })).toHaveAttribute('href', paths.reviewGame('g2'));
    const svg = screen.getByRole('group', { name: 'Precisão por partida ao longo do tempo' });
    expect(svg).toHaveAttribute('viewBox', '0 0 360 180');
    for (const el of svg.querySelectorAll('*')) {
      expect(el.getAttribute('fill') ?? '').not.toContain('#');
      expect(el.getAttribute('stroke') ?? '').not.toContain('#');
    }
    expect(screen.getByText(/Linha laranja/)).toBeInTheDocument();
    // "100%" in 14-unit tabular digits takes about 38 units left of its anchor: it must not start
    // left of the drawing, where the SVG clips it.
    expect(axisLabelRoom(svg)).toBeGreaterThanOrEqual(40);
    phone.unmount();

    // From 640px the phone canvas would stretch its 14-unit labels to about 27px: a wider one keeps them near 14px.
    setMediaQuery(TABLET_QUERY, true);
    const tablet = chart(false);
    const middle = screen.getByRole('group', { name: 'Precisão por partida ao longo do tempo' });
    expect(middle).toHaveAttribute('viewBox', '0 0 720 220');
    expect(axisLabelRoom(middle)).toBeGreaterThanOrEqual(40);
    tablet.unmount();

    const desktop = chart(true);
    const wide = screen.getByRole('group', { name: 'Precisão por partida ao longo do tempo' });
    expect(wide).toHaveAttribute('viewBox', '0 0 1000 200');
    expect(axisLabelRoom(wide)).toBeGreaterThanOrEqual(40);
    desktop.unmount();

    setMediaQuery(TABLET_QUERY, false);
    setMediaQuery(DESKTOP_QUERY, false);
    render(
      <MemoryRouter>
        <TrendChart points={points.slice(0, 1)} />
      </MemoryRouter>,
    );
    expect(screen.getByText('Revise pelo menos duas partidas para ver a evolução.')).toBeInTheDocument();
    expect(screen.queryByRole('link')).toBeNull();
  });
});
