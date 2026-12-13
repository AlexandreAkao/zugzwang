import { beforeEach, describe, expect, it } from 'vitest';
import { parseHeaders, parsePgnCollection, splitPgn } from '../features/review/pgn.ts';
import { exportGamesPgn, gameToPgn, listGames, saveGame, type StoredGame } from './games.ts';

const LICHESS = `[Event "Rated Blitz game"]
[Site "https://lichess.org/abcd1234"]
[Date "2024.03.05"]
[White "me"]
[Black "rival"]
[Result "0-1"]
[ECO "B90"]
[Opening "Sicilian Defense: Najdorf Variation"]

1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 0-1`;

const BOT = `[Event "Zugzwang vs Stockfish"]
[Date "2026.01.31"]
[White "Você"]
[Black "Stockfish nível 3"]
[Result "1-0"]

1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0`;

/** Pasted without tags nor a result marker. */
const BARE = '1. d4 d5 2. c4 e6';

function seed(): StoredGame[] {
  saveGame({ pgn: BOT, white: 'Você', black: 'Stockfish nível 3', result: '1-0', playerColor: 'white', source: 'bot', playedAt: '2026-01-31T12:00:00.000Z' });
  saveGame({ pgn: LICHESS, white: 'me', black: 'rival', result: '0-1', playerColor: 'white', source: 'lichess', playedAt: '2024-03-05T12:00:00.000Z' });
  saveGame({ pgn: BARE, white: 'Brancas', black: 'Pretas', result: '*', playerColor: null, source: 'pgn', playedAt: null });
  return listGames();
}

describe('exportGamesPgn', () => {
  beforeEach(() => localStorage.clear());

  it('writes every saved game (Review and Play) into one PGN that re-imports intact', () => {
    const games = seed();
    const pgn = exportGamesPgn(games);
    expect(splitPgn(pgn)).toHaveLength(3);
    const { games: parsed, errors } = parsePgnCollection(pgn);
    expect(errors).toEqual([]);
    expect(parsed.map((g) => [g.white, g.black, g.result, g.plies])).toEqual([
      ['me', 'rival', '0-1', 10],
      ['Você', 'Stockfish nível 3', '1-0', 7],
      ['Brancas', 'Pretas', '*', 4],
    ]);
    expect(parsed[0].opening).toBe('Sicilian Defense: Najdorf Variation');
    expect(pgn.endsWith('\n')).toBe(true);
  });

  it('orders the games oldest first (games without a date by import time)', () => {
    const pgn = exportGamesPgn(seed());
    const whites = splitPgn(pgn).map((g) => parseHeaders(g).White);
    expect(whites).toEqual(['me', 'Você', 'Brancas']);
  });

  it('keeps tagged games as stored', () => {
    const [bot] = seed().filter((g) => g.source === 'bot');
    expect(gameToPgn(bot)).toBe(BOT);
  });

  it('adds tags and a result to games saved without them', () => {
    const [bare] = seed().filter((g) => g.source === 'pgn');
    const pgn = gameToPgn(bare);
    expect(parseHeaders(pgn)).toEqual({ Event: '?', Site: '?', Date: '????.??.??', Round: '?', White: 'Brancas', Black: 'Pretas', Result: '*' });
    expect(pgn.endsWith('1. d4 d5 2. c4 e6 *')).toBe(true);
    const dated = gameToPgn({ ...bare, playedAt: '2025-07-04T10:00:00.000Z', white: 'Ana "A"', result: '1/2-1/2' });
    expect(parseHeaders(dated)).toMatchObject({ Date: '2025.07.04', White: 'Ana "A"', Result: '1/2-1/2' });
    expect(dated.endsWith(' 1/2-1/2')).toBe(true);
  });

  it('is empty without games', () => {
    expect(exportGamesPgn([])).toBe('');
  });
});
