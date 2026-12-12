import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { setLocale } from '../../i18n/index.ts';
import { saveGame } from '../../lib/games.ts';
import HomePage from './HomePage.tsx';

describe('HomePage', () => {
  beforeEach(() => {
    localStorage.clear();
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
  });

  it('renders pt-BR as stored and switches live to English', () => {
    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    );
    expect(screen.getByText('Bem-vindo ao Zugzwang')).toBeInTheDocument();
    expect(screen.getByText('Você')).toBeInTheDocument();
    expect(screen.getByText('Stockfish nível 3')).toBeInTheDocument();
    expect(screen.getByText('Defesa Siciliana')).toBeInTheDocument();
    expect(screen.getByText('Derrota')).toBeInTheDocument();
    expect(screen.getByText('31/01/2026')).toBeInTheDocument();

    act(() => setLocale('en'));
    expect(screen.getByText('Welcome to Zugzwang')).toBeInTheDocument();
    expect(screen.getByText('You')).toBeInTheDocument();
    expect(screen.getByText('Stockfish level 3')).toBeInTheDocument();
    expect(screen.getByText('Sicilian Defense')).toBeInTheDocument();
    expect(screen.getByText('Loss')).toBeInTheDocument();
    expect(screen.getByText('01/31/2026')).toBeInTheDocument();
    expect(screen.getByText('Review your games to discover your weaknesses.')).toBeInTheDocument();
  });
});
