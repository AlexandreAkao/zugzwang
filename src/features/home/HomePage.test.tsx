import { act, cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setLocale } from '../../i18n/index.ts';
import { saveGame } from '../../lib/games.ts';
import { saveJSON } from '../../lib/storage.ts';
import { OPENINGS } from '../openings/data/index.ts';
import { getLines } from '../openings/model/lines.ts';
import { PROGRESS_KEY, todayISO } from '../openings/progressStore.ts';
import * as reviewSummary from '../review/summary.ts';
import { emptyStats, saveStats } from '../tactics/trainer.ts';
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
  return screen.getByText(label).parentElement!.parentElement!;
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
    expect(screen.getByText('Derrota')).toBeInTheDocument();
    expect(screen.getByText('31/01/2026')).toBeInTheDocument();

    act(() => setLocale('en'));
    expect(screen.getByRole('heading', { level: 1, name: 'Today' })).toBeInTheDocument();
    expect(screen.getByText('You')).toBeInTheDocument();
    expect(screen.getByText('Stockfish level 3')).toBeInTheDocument();
    expect(screen.getByText('Sicilian Defense')).toBeInTheDocument();
    expect(screen.getByText('Loss')).toBeInTheDocument();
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

    const drills = within(card).getByRole('link', { name: /Erros das partidas para refazer/ });
    expect(drills).toHaveAttribute('href', '/review/train');
    expect(within(drills).getByText('em dia')).toHaveClass('text-fg-muted');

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

  it('welcomes a first visit', () => {
    renderHome();

    const card = cardOf('Comece por aqui');
    const links = within(card).getAllByRole('link');
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/review/import', '/play', '/openings']);
    expect(links.map((a) => a.textContent)).toEqual([
      'Importar partidas',
      'Jogar contra o Stockfish',
      'Aprender a primeira linha',
    ]);
    expect(within(card).getByText('Enfrente o motor em 8 níveis.')).toBeInTheDocument();

    expect(screen.queryByText('Treino do dia')).not.toBeInTheDocument();
    expect(screen.queryByText('Precisão média')).not.toBeInTheDocument();
    expect(screen.queryByText('Rating tático')).not.toBeInTheDocument();
    expect(screen.queryByText('Erros graves por partida')).not.toBeInTheDocument();
  });

  it('flags more than one serious error per game', () => {
    saveStats({ ...emptyStats(), played: 1 });
    const summary: reviewSummary.ReviewSummary = {
      gamesReviewed: 2,
      avgAccuracy: 81.25,
      blundersPerGame: 0.5,
      mistakesToDrill: 0,
      topWeakness: null,
      seriousPerGame: 1.5,
      byPhase: [],
      weakness: null,
      weaknessDrills: 0,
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
});
