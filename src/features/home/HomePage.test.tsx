import { act, cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setLocale } from '../../i18n/index.ts';
import { saveGame, updateGame } from '../../lib/games.ts';
import { paths } from '../../lib/paths.ts';
import { saveJSON, STORAGE_PREFIX } from '../../lib/storage.ts';
import { OPENINGS } from '../openings/data/index.ts';
import { getLines } from '../openings/model/lines.ts';
import { PROGRESS_KEY, todayISO } from '../openings/progressStore.ts';
import { seedMistakes } from '../review/__tests__/testUtils.ts';
import { weaknessText } from '../review/insights.ts';
import { KEYS, loadIndex } from '../review/store.ts';
import * as reviewSummary from '../review/summary.ts';
import { emptyStats, INITIAL_RATING, saveStats, STATS_KEY } from '../tactics/trainer.ts';
import { expectNoCardInCard } from '../../test/cards.ts';
import HomePage from './HomePage.tsx';

function renderHome() {
  return render(
    <MemoryRouter>
      <HomePage />
    </MemoryRouter>,
  );
}

function cardOf(title: string): HTMLElement {
  return screen.getByRole('heading', { name: title }).closest('section')!;
}

function statOf(label: string): HTMLElement {
  return screen.getByRole('group', { name: label });
}

/** Some opening progress, so the page is not a first visit. */
function startOpeningLine() {
  const line = getLines(OPENINGS[0])[0];
  const today = todayISO(new Date());
  saveJSON(PROGRESS_KEY, { [line.id]: { box: 1, due: today, lastReviewed: today, reps: 1, lapses: 0 } });
}

beforeEach(() => localStorage.clear());

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('HomePage', () => {
  it('renders pt-BR as stored and switches live to English', () => {
    saveGame({
      pgn: '1. e4 c5 *',
      white: 'Você',
      black: 'Stockfish nível 3',
      result: '0-1',
      playerColor: 'white',
      source: 'bot',
      playedAt: '2026-01-31T12:00:00.000Z',
      opening: 'Defesa Siciliana',
    });
    renderHome();
    expect(screen.getByRole('heading', { level: 1, name: 'Hoje' })).toBeInTheDocument();
    expect(screen.getByText('Você')).toBeInTheDocument();
    expect(screen.getByText('Stockfish nível 3')).toBeInTheDocument();
    expect(screen.getByText('Defesa Siciliana')).toBeInTheDocument();
    expect(screen.getByText(/Derrota/)).toBeInTheDocument();
    expect(screen.getByText('vs Stockfish')).toBeInTheDocument();
    expect(screen.getByText('31/01/2026')).toBeInTheDocument();

    act(() => setLocale('en'));
    expect(screen.getByRole('heading', { level: 1, name: 'Today' })).toBeInTheDocument();
    expect(screen.getByText('You')).toBeInTheDocument();
    expect(screen.getByText('Stockfish level 3')).toBeInTheDocument();
    expect(screen.getByText('Sicilian Defense')).toBeInTheDocument();
    expect(screen.getByText(/Loss/)).toBeInTheDocument();
    expect(screen.getByText('vs Stockfish')).toBeInTheDocument();
    expect(screen.getByText('01/31/2026')).toBeInTheDocument();
    expect(screen.getByText("Today's training")).toBeInTheDocument();
    expect(screen.getByText('Average accuracy')).toBeInTheDocument();
  });

  it("titles the page with today's date", () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 15, 12));
    renderHome();
    const h1s = screen.getAllByRole('heading', { level: 1 });
    expect(h1s).toHaveLength(1);
    expect(h1s[0]).toHaveTextContent('Hoje');
    expect(screen.getByText('Terça-feira, 15 de dezembro')).toBeInTheDocument();

    act(() => setLocale('en'));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Today');
    expect(screen.getByText('Tuesday, December 15')).toBeInTheDocument();
  });

  it("lists today's queues", () => {
    const line = getLines(OPENINGS[0])[0];
    const yesterday = todayISO(new Date(Date.now() - 24 * 60 * 60 * 1000));
    saveJSON(PROGRESS_KEY, { [line.id]: { box: 1, due: yesterday, lastReviewed: yesterday, reps: 1, lapses: 0 } });
    renderHome();

    const card = cardOf('Treino do dia');
    const openings = within(card).getByRole('link', { name: /Linhas de abertura para revisar/ });
    expect(openings).toHaveAttribute('href', '/openings/review');
    expect(within(openings).getByText('1')).toHaveClass('tabular-nums');
    expect(within(openings).getByText('Linhas de abertura para revisar')).not.toHaveClass('text-fg-muted');

    const drills = within(card).getByRole('link', { name: /Erros das partidas para refazer/ });
    expect(drills).toHaveAttribute('href', '/review/train');
    expect(within(drills).getByText('em dia')).toHaveClass('text-fg-muted');
    expect(within(drills).getByText('Erros das partidas para refazer')).toHaveClass('text-fg-muted');

    const tactics = within(card).getByRole('link', { name: /Táticas/ });
    expect(tactics).toHaveAttribute('href', '/tactics');
    expect(within(tactics).getByText('Rating 1500 · sequência 0')).toBeInTheDocument();

    expect(within(card).getByRole('link', { name: 'Começar treino' })).toHaveAttribute('href', '/openings/review');
    expect(screen.queryByText('Comece por aqui')).not.toBeInTheDocument();
  });

  it('starts with tactics when only tactics were played', () => {
    saveStats({ ...emptyStats(), played: 1, streak: 2 });
    renderHome();

    expect(screen.queryByText('Comece por aqui')).not.toBeInTheDocument();
    const card = cardOf('Treino do dia');
    expect(within(card).getAllByText('em dia')).toHaveLength(2);
    expect(within(card).getByText('Rating 1500 · sequência 2')).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: 'Começar treino' })).toHaveAttribute('href', '/tactics');
    expect(screen.getByText('Sequência atual: 2')).toBeInTheDocument();
  });

  it('shows the default rating for saved stats whose rating is not a number', () => {
    saveJSON(STATS_KEY, { rating: null, played: 2, streak: 'x' });
    renderHome();

    const tactics = within(cardOf('Treino do dia')).getByRole('link', { name: /Táticas/ });
    expect(tactics).toHaveTextContent(`Rating ${INITIAL_RATING} · sequência 0`);
    expect(tactics).not.toHaveTextContent('null');
    expect(within(statOf('Rating tático')).getByText(String(INITIAL_RATING))).toBeInTheDocument();
  });

  it('welcomes a first visit', () => {
    renderHome();

    const card = cardOf('Comece por aqui');
    const links = within(card).getAllByRole('link');
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/review/import', '/play', '/openings']);
    const names = ['Importar partidas', 'Jogar contra o Stockfish', 'Aprender a primeira linha'];
    names.forEach((name, i) => expect(links[i]).toHaveAccessibleName(name));
    // Each block is one tile: the title reads as a link, the description describes it.
    const play = within(card).getByRole('link', { name: 'Jogar contra o Stockfish' });
    expect(play).toHaveAccessibleDescription('Enfrente o motor em 8 níveis.');
    expect(within(play).getByText('Jogar contra o Stockfish')).toHaveClass('text-fg', 'font-semibold');
    expect(within(play).getByText('Enfrente o motor em 8 níveis.')).toHaveClass('text-fg-muted');

    expect(screen.queryByText('Treino do dia')).not.toBeInTheDocument();
    expect(screen.queryByText('Precisão média')).not.toBeInTheDocument();
    expect(screen.queryByText('Rating tático')).not.toBeInTheDocument();
    expect(screen.queryByText('Erros graves por partida')).not.toBeInTheDocument();
  });

  it('first visit shows each shortcut as a block with a start cue', () => {
    renderHome();
    const card = cardOf('Comece por aqui');
    for (const name of ['Importar partidas', 'Jogar contra o Stockfish', 'Aprender a primeira linha']) {
      const link = within(card).getByRole('link', { name });
      // A filled block whose border shows only on hover; the fill stays, so text contrast does not change.
      expect(link).toHaveClass('rounded-card', 'bg-surface-2', 'border-transparent', 'hover:border-line-strong', 'flex', 'flex-col');
      expect(link.className).not.toMatch(/hover:bg-/);
      expect(within(link).getByText('Começar')).toHaveClass('text-accent-text');
    }
    // The cue is visual: the name stays the title and the description stays the text.
    expect(within(card).getByRole('link', { name: 'Importar partidas' })).toHaveAccessibleDescription(
      'Traga suas partidas do Lichess, do Chess.com ou de um PGN.',
    );

    act(() => setLocale('en'));
    const en = cardOf('Start here');
    expect(within(within(en).getByRole('link', { name: 'Import games' })).getByText('Start')).toBeInTheDocument();
  });

  it('shows the three stats in one row on every width', () => {
    startOpeningLine();
    renderHome();
    const stats = ['Precisão média', 'Rating tático', 'Erros graves por partida'].map(statOf);
    const row = stats[0].parentElement!;
    expect(stats.every((s) => s.parentElement === row)).toBe(true);
    expect(row).toHaveClass('grid', 'grid-cols-3', 'gap-2', 'sm:gap-4');
    expect(row.className).not.toMatch(/\b\w+:grid-cols-/);
    for (const stat of stats) expect(stat).toHaveClass('p-3', 'sm:p-4');
  });

  it('recent games keep their fixed widths only from sm up', () => {
    saveGame({ pgn: '1. e4 *', white: 'Ana', black: 'Bia', result: '1-0', playerColor: 'white', source: 'pgn', playedAt: '2026.01.31' });
    renderHome();
    const row = within(cardOf('Últimas partidas')).getByRole('link');
    // A tighter gap on phones leaves the players at least 150px at 390px.
    expect(row).toHaveClass('gap-2', 'sm:gap-3');
    expect(row).not.toHaveClass('gap-3');
    const result = within(row).getByText(/1-0/).closest('a > span')!;
    expect(result).toHaveClass('sm:min-w-[7rem]');
    expect(result).not.toHaveClass('min-w-[7rem]');
    const date = within(row).getByText('31/01/2026');
    expect(date).toHaveClass('sm:w-24');
    expect(date).not.toHaveClass('w-24');
  });

  it('flags more than one serious error per game', () => {
    saveStats({ ...emptyStats(), played: 1 });
    const summary: reviewSummary.ReviewSummary = {
      gamesReviewed: 2,
      avgAccuracy: 81.25,
      mistakesToDrill: 0,
      seriousPerGame: 1.5,
      byPhase: [],
      weakness: null,
      weaknessDrills: 0,
      gamesWithoutColor: 0,
      gamesAgainstBot: 0,
    };
    const spy = vi.spyOn(reviewSummary, 'getReviewSummary').mockReturnValue(summary);
    renderHome();

    expect(screen.getByText('81,3%')).toBeInTheDocument();
    expect(within(statOf('Erros graves por partida')).getByText('1,5')).toHaveClass('text-danger-text');
    expect(screen.getByText('Erros, chances perdidas e blunders')).toBeInTheDocument();
    cleanup();

    spy.mockReturnValue({ ...summary, seriousPerGame: 1 });
    renderHome();
    const value = within(statOf('Erros graves por partida')).getByText('1,0');
    expect(value).toHaveClass('text-fg');
    expect(value).not.toHaveClass('text-danger-text');
  });

  it('invites to play or import with no games', () => {
    startOpeningLine();
    renderHome();

    const card = cardOf('Últimas partidas');
    expect(within(card).getByText('Nenhuma partida salva ainda')).toBeInTheDocument();
    expect(
      within(card).getByText('Jogue contra o Stockfish ou importe suas partidas para revisá-las aqui.'),
    ).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: 'Jogar contra o Stockfish' })).toHaveAttribute('href', '/play');
    expect(within(card).getByRole('link', { name: 'Importar partidas' })).toHaveAttribute('href', '/review/import');
    // No bordered box inside either card.
    for (const title of ['Últimas partidas', 'Onde estou errando']) expectNoCardInCard(cardOf(title));
  });

  it('shows the main weakness by phase', () => {
    seedMistakes(4, true);
    const { weakness } = reviewSummary.getReviewSummary();
    expect(weakness).not.toBeNull();
    renderHome();

    const card = cardOf('Onde estou errando');
    expect(within(card).getByText(weaknessText(weakness!, 'pt-BR'))).toHaveClass('text-reading', 'font-semibold');
    for (const name of ['Abertura', 'Meio-jogo', 'Final']) {
      expect(within(card).getByRole('progressbar', { name })).toBeInTheDocument();
    }
    expect(within(card).getByRole('link', { name: 'Treinar este tema' })).toHaveAttribute(
      'href',
      paths.reviewTrain({ phase: weakness!.phase }),
    );
    expect(within(card).getByRole('link', { name: 'Ver detalhes' })).toHaveAttribute('href', '/review/mistakes');

    act(() => setLocale('en'));
    const en = cardOf('Where I go wrong');
    expect(within(en).getByText(weaknessText(weakness!, 'en'))).toBeInTheDocument();
    expect(weaknessText(weakness!, 'en')).not.toBe(weaknessText(weakness!, 'pt-BR'));
    for (const name of ['Opening', 'Middlegame', 'Endgame']) {
      expect(within(en).getByRole('progressbar', { name })).toBeInTheDocument();
    }
  });

  it('points to the games when none is reviewed', () => {
    saveGame({ pgn: '1. e4 *', white: 'Eu', black: 'Ana', result: '*', playerColor: 'white', source: 'pgn', playedAt: null });
    renderHome();

    const card = cardOf('Onde estou errando');
    expect(within(card).getByText('Nenhuma partida revisada')).toBeInTheDocument();
    expect(within(card).getByText('Revise uma partida para ver onde você mais erra.')).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: 'Ver minhas partidas' })).toHaveAttribute('href', '/review');
    expect(within(card).queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('points to import with no games', () => {
    startOpeningLine();
    renderHome();

    const card = cardOf('Onde estou errando');
    expect(within(card).getByText('Nenhuma partida revisada')).toBeInTheDocument();
    expect(within(card).getByText('Importe suas partidas para ver onde você mais erra.')).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: 'Importar partidas' })).toHaveAttribute('href', '/review/import');
  });

  it('hides both columns on a first visit', () => {
    renderHome();
    expect(screen.queryByText('Últimas partidas')).not.toBeInTheDocument();
    expect(screen.queryByText('Onde estou errando')).not.toBeInTheDocument();
  });

  it('renders over game rows with broken dates', () => {
    const good = saveGame({ pgn: '1. e4 *', white: 'Ana', black: 'Bia', result: '*', playerColor: 'white', source: 'pgn', playedAt: null })!;
    const key = `${STORAGE_PREFIX}games`;
    const [row] = JSON.parse(localStorage.getItem(key)!) as Record<string, unknown>[];
    const broken = [
      { ...row, id: 'no-imported', pgn: '1. d4 *', white: 'Caio', importedAt: undefined },
      { ...row, id: 'numeric-played', pgn: '1. c4 *', white: 'Davi', playedAt: 5 },
    ];
    for (const bad of broken) {
      localStorage.setItem(key, JSON.stringify([bad, row, null]));
      renderHome();
      expect(screen.getByRole('heading', { level: 1, name: 'Hoje' })).toBeInTheDocument();
      const card = cardOf('Últimas partidas');
      expect(within(card).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual([paths.reviewGame(good.id)]);
      expect(screen.queryByText('Comece por aqui')).not.toBeInTheDocument();
      cleanup();
    }
  });

  it('reads a PGN date as a calendar day', () => {
    saveGame({ pgn: '1. e4 *', white: 'Ana', black: 'Bia', result: '*', playerColor: 'white', source: 'pgn', playedAt: '2026.01.31' });
    renderHome();
    expect(within(cardOf('Últimas partidas')).getByText('31/01/2026')).toBeInTheDocument();
  });

  it('shows six games and links to all of them', () => {
    for (let i = 0; i < 7; i++) {
      saveGame({ pgn: `1. e4 e5 ${i} *`, white: 'Ana', black: `Bia ${i}`, result: '*', playerColor: 'white', source: 'pgn', playedAt: null });
    }
    renderHome();
    const card = cardOf('Últimas partidas');
    expect(within(card).getAllByRole('listitem')).toHaveLength(6);
    expect(within(card).getByRole('link', { name: 'Ver todas (7)' })).toHaveAttribute('href', '/review');
  });

  it('shows the phases when no weakness stands out', () => {
    seedMistakes(0);
    renderHome();
    const card = cardOf('Onde estou errando');
    expect(within(card).getByText('Nenhum ponto fraco recorrente encontrado ainda.')).toBeInTheDocument();
    for (const name of ['Abertura', 'Meio-jogo', 'Final']) {
      expect(within(card).getByRole('progressbar', { name })).toBeInTheDocument();
    }
    expect(within(card).queryByRole('link', { name: 'Treinar este tema' })).not.toBeInTheDocument();
  });

  it('offers no drill for a weakness without puzzles', () => {
    seedMistakes(4, true);
    const summary = reviewSummary.getReviewSummary();
    expect(summary.weakness).not.toBeNull();
    vi.spyOn(reviewSummary, 'getReviewSummary').mockReturnValue({ ...summary, weaknessDrills: 0 });
    renderHome();

    const card = cardOf('Onde estou errando');
    expect(within(card).getByText(weaknessText(summary.weakness!, 'pt-BR'))).toBeInTheDocument();
    expect(within(card).queryByRole('link', { name: 'Treinar este tema' })).not.toBeInTheDocument();
  });

  it('asks for the color when no reviewed game has one', () => {
    const game = seedMistakes(2);
    updateGame(game.id, { playerColor: null });
    renderHome();

    const card = cardOf('Onde estou errando');
    expect(within(card).getByText('Ainda não há partidas revisadas com a sua cor definida.')).toBeInTheDocument();
    expect(
      within(card).getByText('1 partida revisada está sem a sua cor definida e não entra nas estatísticas.'),
    ).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: 'Definir em Minhas partidas' })).toHaveAttribute('href', '/review');
    expect(within(card).queryByText('Nenhum ponto fraco recorrente encontrado ainda.')).not.toBeInTheDocument();
    expect(within(card).queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('says why there are no figures when every reviewed game is against the bot', () => {
    const game = seedMistakes(2);
    updateGame(game.id, { source: 'bot' });
    renderHome();

    const card = cardOf('Onde estou errando');
    expect(within(card).getByText('Só há partidas revisadas contra o Stockfish.')).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: 'Importar partidas' })).toHaveAttribute('href', '/review/import');
    expect(card).not.toHaveTextContent('sem a sua cor definida');
    expect(within(card).queryByRole('progressbar')).not.toBeInTheDocument();
    expect(within(statOf('Precisão média')).getByText('—')).toBeInTheDocument();
    // The mistakes made against it are still there to train.
    expect(reviewSummary.getReviewSummary().mistakesToDrill).toBe(2);
  });

  it('asks for the color without denying the games against the bot', () => {
    const game = seedMistakes(2);
    updateGame(game.id, { playerColor: null });
    const bot = saveGame({ pgn: '1. c4 *', white: 'Você', black: 'Stockfish nível 3', result: '*', playerColor: 'white', source: 'bot', playedAt: null })!;
    saveJSON(KEYS.index, { ...loadIndex(), [bot.id]: loadIndex()[game.id] });
    renderHome();

    const card = cardOf('Onde estou errando');
    expect(within(card).getByText('Nenhuma partida revisada entra nas estatísticas ainda.')).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: 'Definir em Minhas partidas' })).toBeInTheDocument();
  });

  it('leaves the data section to its dialog', () => {
    startOpeningLine();
    renderHome();
    expect(screen.queryByRole('button', { name: 'Exportar backup' })).not.toBeInTheDocument();
  });
});
