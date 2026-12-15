import { describe, expect, it } from 'vitest';
import { setLocale } from '../../i18n/index.ts';
import { buildPgn, outcomeOf, playerNames, replay, resignOutcome, takebackPlies, verdict, type BotGame } from './game.ts';
import { BOT_LEVELS } from './levels.ts';

const base: BotGame = { playerColor: 'white', levelId: 3, moves: [], startedAt: '2026-12-12T15:00:00.000Z' };

describe('play game helpers', () => {
  it('detects checkmate and builds a PGN with headers', () => {
    const game: BotGame = {
      ...base, playerColor: 'black', moves: ['f2f3', 'e7e5', 'g2g4', 'd8h4'],
      startedAt: new Date(2026, 11, 12).toISOString(), // PGN dates use local time.
    };
    const outcome = outcomeOf(replay(game.moves))!;
    expect(outcome).toEqual({ result: '0-1', reason: 'Xeque-mate' });
    expect(verdict(outcome.result, 'black')).toBe('win');
    const pgn = buildPgn(game, outcome);
    expect(pgn).toContain('[White "Stockfish nível 3"]');
    expect(pgn).toContain('[Black "Você"]');
    expect(pgn).toContain('[Result "0-1"]');
    expect(pgn).toContain('[Date "2026.12.12"]');
    expect(pgn).toMatch(/2\. g4 Qh4# 0-1$/);
  });

  it('returns null while the game goes on, and handles resignation', () => {
    expect(outcomeOf(replay(['e2e4']))).toBeNull();
    expect(resignOutcome('white')).toEqual({ result: '0-1', reason: 'Desistência' });
    expect(verdict('0-1', 'white')).toBe('loss');
    expect(verdict('1/2-1/2', 'black')).toBe('draw');
  });

  it('ends the game on a threefold repetition (the replayed game keeps its history)', () => {
    const shuffle = ['g1f3', 'g8f6', 'f3g1', 'f6g8'];
    expect(outcomeOf(replay([...shuffle, 'g1f3', 'g8f6', 'f3g1']), 'en')).toBeNull();
    // The start position comes up for the third time.
    expect(outcomeOf(replay([...shuffle, ...shuffle]), 'en')).toEqual({ result: '1/2-1/2', reason: 'Threefold repetition' });
  });

  it('writes English names, headers and reasons in English', () => {
    const game: BotGame = { ...base, playerColor: 'black', moves: ['f2f3', 'e7e5', 'g2g4', 'd8h4'] };
    const outcome = outcomeOf(replay(game.moves), 'en')!;
    expect(outcome).toEqual({ result: '0-1', reason: 'Checkmate' });
    const pgn = buildPgn(game, outcome, 'en');
    expect(pgn).toContain('[Event "Game against Stockfish"]');
    expect(pgn).toContain('[White "Stockfish level 3"]');
    expect(pgn).toContain('[Black "You"]');
    expect(pgn).toContain('[Termination "Checkmate"]');
    setLocale('en');
    expect(resignOutcome('black')).toEqual({ result: '1-0', reason: 'Resignation' });
    expect(playerNames(game)).toEqual({ white: 'Stockfish level 3', black: 'You' });
  });

  it('has every bot level named in both languages', () => {
    for (const l of BOT_LEVELS) {
      expect(l.name['pt-BR']).toBeTruthy();
      expect(l.name.en).toBeTruthy();
      expect(l.name.en).not.toMatch(/[À-ÿ]/);
    }
    expect(BOT_LEVELS.map((l) => l.name.en)).toContain('Beginner');
  });

  it('computes takeback plies', () => {
    expect(takebackPlies({ ...base, moves: [] })).toBe(0);
    expect(takebackPlies({ ...base, moves: ['e2e4'] })).toBe(1); // bot thinking
    expect(takebackPlies({ ...base, moves: ['e2e4', 'e7e5'] })).toBe(2);
    const black: BotGame = { ...base, playerColor: 'black' };
    expect(takebackPlies({ ...black, moves: ['e2e4'] })).toBe(0); // only the bot's first move
    expect(takebackPlies({ ...black, moves: ['e2e4', 'e7e5'] })).toBe(1);
    expect(takebackPlies({ ...black, moves: ['e2e4', 'e7e5', 'g1f3'] })).toBe(2);
  });
});
