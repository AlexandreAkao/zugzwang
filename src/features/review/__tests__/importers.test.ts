import { describe, expect, it } from 'vitest';
import { getGame, listGames } from '../../../lib/games';
import { importGames } from '../importGames';
import {
  ImportError,
  fetchChessComGames,
  fetchLichessGames,
  lichessGamesUrl,
  parseChessComArchives,
  parseChessComMonth,
  parseLichessNdjson,
  type FetchLike,
} from '../importers';

const LICHESS_PGN_1 = `[Event "Rated Blitz game"]
[Site "https://lichess.org/q7ZvsdUF"]
[Date "2024.05.01"]
[White "Lance5500"]
[Black "TryingHard87"]
[Result "1-0"]
[UTCDate "2024.05.01"]
[UTCTime "10:00:00"]
[ECO "D31"]
[Opening "Semi-Slav Defense: Marshall Gambit"]

1. d4 d5 2. c4 c6 3. Nc3 e6 4. e4 1-0`;

const LICHESS_PGN_2 = `[Event "Casual"]
[White "TryingHard87"]
[Black "lichess AI level 3"]
[Result "1/2-1/2"]

1. e4 e5 2. Nf3 Nc6 1/2-1/2`;

const LICHESS_NDJSON = [
  JSON.stringify({
    id: 'q7ZvsdUF',
    rated: true,
    variant: 'standard',
    speed: 'blitz',
    createdAt: 1714557600000,
    status: 'resign',
    players: {
      white: { user: { name: 'Lance5500', id: 'lance5500' }, rating: 2389 },
      black: { user: { name: 'TryingHard87', id: 'tryinghard87' }, rating: 2498 },
    },
    winner: 'white',
    opening: { eco: 'D31', name: 'Semi-Slav Defense: Marshall Gambit', ply: 7 },
    moves: 'd4 d5 c4 c6 Nc3 e6 e4',
    pgn: LICHESS_PGN_1,
  }),
  JSON.stringify({
    id: 'ai000001',
    variant: 'standard',
    speed: 'rapid',
    createdAt: 1714471200000,
    status: 'draw',
    players: { white: { user: { name: 'TryingHard87', id: 'tryinghard87' } }, black: { aiLevel: 3 } },
    pgn: LICHESS_PGN_2,
  }),
  JSON.stringify({ id: 'zh000001', variant: 'crazyhouse', status: 'mate', pgn: LICHESS_PGN_2 }),
  JSON.stringify({ id: 'live0001', variant: 'standard', status: 'started', pgn: LICHESS_PGN_2 }),
  '',
  'not json',
].join('\n');

const CHESSCOM_ARCHIVES = JSON.stringify({
  archives: [
    'https://api.chess.com/pub/player/hikaru/games/2024/03',
    'https://api.chess.com/pub/player/hikaru/games/2024/04',
  ],
});

const CC_PGN = (white: string, black: string, result: string, moves: string) => `[Event "Live Chess"]
[Site "Chess.com"]
[Date "2024.04.10"]
[White "${white}"]
[Black "${black}"]
[Result "${result}"]
[ECO "B20"]
[ECOUrl "https://www.chess.com/openings/Sicilian-Defense-2.Nf3"]
[UTCDate "2024.04.10"]
[UTCTime "18:00:00"]

${moves} ${result}`;

const CHESSCOM_APRIL = JSON.stringify({
  games: [
    {
      url: 'https://www.chess.com/game/live/1',
      pgn: CC_PGN('Hikaru', 'Opponent', '1-0', '1. e4 c5 2. Nf3'),
      end_time: 1712772000,
      rules: 'chess',
      time_class: 'blitz',
      white: { username: 'Hikaru', rating: 3200, result: 'win' },
      black: { username: 'Opponent', rating: 2900, result: 'resigned' },
    },
    {
      url: 'https://www.chess.com/game/live/2',
      pgn: CC_PGN('Other', 'hikaru', '1/2-1/2', '1. d4 d5'),
      end_time: 1712858400,
      rules: 'chess',
      time_class: 'rapid',
      white: { username: 'Other', result: 'agreed' },
      black: { username: 'hikaru', result: 'agreed' },
    },
    { url: 'x', pgn: CC_PGN('a', 'b', '1-0', '1. e4'), rules: 'chess960', white: {}, black: {} },
  ],
});

const CHESSCOM_MARCH = JSON.stringify({
  games: [
    {
      url: 'https://www.chess.com/game/live/0',
      pgn: CC_PGN('Hikaru', 'Old', '0-1', '1. c4 e5'),
      end_time: 1710000000,
      rules: 'chess',
      white: { username: 'Hikaru', result: 'checkmated' },
      black: { username: 'Old', result: 'win' },
    },
  ],
});

function fakeFetch(routes: Record<string, { status?: number; body: string }>) {
  const calls: { url: string; headers?: Record<string, string> }[] = [];
  const fn: FetchLike = async (url, init) => {
    calls.push({ url, headers: init?.headers });
    const r = routes[url] ?? Object.entries(routes).find(([k]) => url.startsWith(k))?.[1];
    if (!r) return { ok: false, status: 404, text: async () => 'not found' };
    const status = r.status ?? 200;
    return { ok: status >= 200 && status < 300, status, text: async () => r.body };
  };
  return { fn, calls };
}

describe('Lichess', () => {
  it('parses NDJSON, skips variants/ongoing games, detects player color', () => {
    const games = parseLichessNdjson(LICHESS_NDJSON, 'TryingHard87');
    expect(games).toHaveLength(2);
    expect(games[0]).toMatchObject({
      white: 'Lance5500',
      black: 'TryingHard87',
      result: '1-0',
      playerColor: 'black',
      opening: 'Semi-Slav Defense: Marshall Gambit',
      url: 'https://lichess.org/q7ZvsdUF',
      playedAt: '2024-05-01T10:00:00.000Z',
      speed: 'blitz',
    });
    expect(games[1]).toMatchObject({ white: 'TryingHard87', black: 'Stockfish nível 3', result: '1/2-1/2', playerColor: 'white' });
    expect(games[1].opening).toBe('Jogo do Peão do Rei'); // no Opening field/tag → first-moves book
  });

  it('builds the API URL and requests NDJSON', async () => {
    expect(lichessGamesUrl('max', 20)).toBe(
      'https://lichess.org/api/games/user/max?max=20&pgnInJson=true&opening=true&clocks=true&evals=false&moves=true&tags=true',
    );
    const { fn, calls } = fakeFetch({ 'https://lichess.org/api/games/user/tryinghard87': { body: LICHESS_NDJSON } });
    const games = await fetchLichessGames('tryinghard87', { max: 5, fetchFn: fn });
    expect(games).toHaveLength(2);
    expect(calls[0].headers?.Accept).toBe('application/x-ndjson');
    expect(calls[0].url).toContain('max=5');
  });

  it('adds readings to older imports without duplicating the game or replacing its analyzed PGN', () => {
    localStorage.clear();
    const [original] = parseLichessNdjson(LICHESS_NDJSON, 'TryingHard87');
    const { added: [game] } = importGames([original], 'lichess', []);
    const timed = { ...original, pgn: original.pgn.replace('1. d4 d5', '1. d4 { [%clk 0:02:58] } 1... d5 { [%clk 0:02:57] }') };
    expect(importGames([timed], 'lichess', [])).toEqual({ added: [], duplicates: 1, failed: 0 });
    expect(importGames([timed], 'lichess', [])).toEqual({ added: [], duplicates: 1, failed: 0 });
    expect(listGames()).toHaveLength(1);
    expect(getGame(game.id)).toMatchObject({ pgn: original.pgn, moveClockSeconds: [178, 177, null, null, null, null, null] });
  });

  it('maps HTTP errors to pt-BR messages', async () => {
    const { fn } = fakeFetch({});
    await expect(fetchLichessGames('ghost', { fetchFn: fn })).rejects.toThrow('Usuário não encontrado no Lichess.');
    const limited = fakeFetch({ 'https://lichess.org/api/games/user/max': { status: 429, body: '' } });
    await expect(fetchLichessGames('max', { fetchFn: limited.fn })).rejects.toThrow(/limitou/);
    await expect(fetchLichessGames('bad name!', { fetchFn: fn })).rejects.toBeInstanceOf(ImportError);
    const offline: FetchLike = async () => {
      throw new TypeError('Failed to fetch');
    };
    await expect(fetchLichessGames('max', { fetchFn: offline })).rejects.toThrow(/Não foi possível conectar/);
  });
});

describe('Chess.com', () => {
  it('parses archives and monthly games', () => {
    expect(parseChessComArchives(CHESSCOM_ARCHIVES)).toHaveLength(2);
    const games = parseChessComMonth(CHESSCOM_APRIL, 'HIKARU');
    expect(games).toHaveLength(2); // chess960 skipped
    // newest first
    expect(games[0]).toMatchObject({ white: 'Other', black: 'hikaru', result: '1/2-1/2', playerColor: 'black', speed: 'rapid' });
    expect(games[1]).toMatchObject({
      white: 'Hikaru',
      result: '1-0',
      playerColor: 'white',
      opening: 'Sicilian Defense',
      url: 'https://www.chess.com/game/live/1',
      playedAt: new Date(1712772000 * 1000).toISOString(),
    });
  });

  it('walks back through the latest archives until enough games', async () => {
    const { fn, calls } = fakeFetch({
      'https://api.chess.com/pub/player/hikaru/games/archives': { body: CHESSCOM_ARCHIVES },
      'https://api.chess.com/pub/player/hikaru/games/2024/04': { body: CHESSCOM_APRIL },
      'https://api.chess.com/pub/player/hikaru/games/2024/03': { body: CHESSCOM_MARCH },
    });
    const all = await fetchChessComGames('Hikaru', { max: 10, fetchFn: fn });
    expect(all).toHaveLength(3);
    expect(calls.map((c) => c.url)).toEqual([
      'https://api.chess.com/pub/player/hikaru/games/archives',
      'https://api.chess.com/pub/player/hikaru/games/2024/04',
      'https://api.chess.com/pub/player/hikaru/games/2024/03',
    ]);
    expect(all[2]).toMatchObject({ result: '0-1', playerColor: 'white' });

    const few = fakeFetch({
      'https://api.chess.com/pub/player/hikaru/games/archives': { body: CHESSCOM_ARCHIVES },
      'https://api.chess.com/pub/player/hikaru/games/2024/04': { body: CHESSCOM_APRIL },
    });
    const two = await fetchChessComGames('hikaru', { max: 2, fetchFn: few.fn });
    expect(two).toHaveLength(2);
    expect(few.calls).toHaveLength(2);
  });

  it('handles users without games and unknown users', async () => {
    const empty = fakeFetch({ 'https://api.chess.com/pub/player/newbie/games/archives': { body: '{"archives":[]}' } });
    expect(await fetchChessComGames('newbie', { fetchFn: empty.fn })).toEqual([]);
    const none = fakeFetch({});
    await expect(fetchChessComGames('ghost', { fetchFn: none.fn })).rejects.toThrow('Usuário não encontrado no Chess.com.');
  });
});
