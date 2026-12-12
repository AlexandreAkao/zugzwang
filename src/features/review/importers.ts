import type { Color } from './types';
import { normaliseName, openingOfPgn, parseHeaders, pgnDateToIso } from './pgn';
import { openingFromTags } from './openings';

/** A game fetched from an online source, ready for `saveGame`. */
export interface RemoteGame {
  pgn: string;
  white: string;
  black: string;
  result: string;
  playerColor: Color | null;
  playedAt: string | null;
  opening: string | null;
  url: string | null;
  speed: string | null;
}

export type FetchLike = (input: string, init?: { headers?: Record<string, string>; signal?: AbortSignal }) => Promise<{
  ok: boolean;
  status: number;
  text(): Promise<string>;
}>;

export class ImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImportError';
  }
}

function httpError(status: number, site: string): ImportError {
  if (status === 404) return new ImportError(`Usuário não encontrado no ${site}.`);
  if (status === 429) return new ImportError(`O ${site} limitou as requisições. Tente novamente em um minuto.`);
  return new ImportError(`Erro ao consultar o ${site} (HTTP ${status}).`);
}

async function getText(fetchFn: FetchLike, url: string, site: string, init?: Parameters<FetchLike>[1]): Promise<string> {
  let res: Awaited<ReturnType<FetchLike>>;
  try {
    res = await fetchFn(url, init);
  } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') throw e;
    throw new ImportError(
      `Não foi possível conectar ao ${site}. Verifique sua conexão ou tente mais tarde — ` +
        'como alternativa, baixe o PGN das suas partidas no site e cole aqui.',
    );
  }
  if (!res.ok) throw httpError(res.status, site);
  return res.text();
}

const defaultFetch: FetchLike = (input, init) => fetch(input, init);

function isValidUsername(u: string): boolean {
  return /^[A-Za-z0-9_-]{2,30}$/.test(u.trim());
}

// ---------------------------------------------------------------- Lichess

interface LichessPlayer {
  user?: { name?: string; id?: string };
  aiLevel?: number;
  rating?: number;
}

interface LichessGameJson {
  id: string;
  variant?: string;
  speed?: string;
  status?: string;
  createdAt?: number;
  lastMoveAt?: number;
  winner?: 'white' | 'black';
  players?: { white?: LichessPlayer; black?: LichessPlayer };
  opening?: { eco?: string; name?: string };
  pgn?: string;
  moves?: string;
  initialFen?: string;
}

const LICHESS_DRAW_STATUSES = new Set(['draw', 'stalemate']);

function lichessName(p: LichessPlayer | undefined): string {
  if (!p) return '?';
  if (p.user?.name) return p.user.name;
  if (p.aiLevel) return `Stockfish nível ${p.aiLevel}`;
  return 'Anônimo';
}

function lichessResult(g: LichessGameJson): string {
  if (g.winner === 'white') return '1-0';
  if (g.winner === 'black') return '0-1';
  if (g.status && (LICHESS_DRAW_STATUSES.has(g.status) || g.status === 'outoftime' || g.status === 'timeout')) {
    // outoftime/timeout without a winner = draw by insufficient material on time
    return '1/2-1/2';
  }
  if (g.status === 'started' || g.status === 'created') return '*';
  return '1/2-1/2';
}

/** Parse the NDJSON body of `GET /api/games/user/{user}` (with `pgnInJson=true`). */
export function parseLichessNdjson(body: string, username: string): RemoteGame[] {
  const me = normaliseName(username);
  const out: RemoteGame[] = [];
  for (const line of body.split('\n')) {
    const t = line.trim();
    if (!t) continue;
    let g: LichessGameJson;
    try {
      g = JSON.parse(t) as LichessGameJson;
    } catch {
      continue;
    }
    if (g.variant && g.variant !== 'standard' && g.variant !== 'fromPosition') continue;
    if (g.status === 'started' || g.status === 'created' || g.status === 'aborted') continue;
    if (!g.pgn || !g.pgn.trim()) continue;
    const white = lichessName(g.players?.white);
    const black = lichessName(g.players?.black);
    const wId = normaliseName(g.players?.white?.user?.id ?? g.players?.white?.user?.name ?? '');
    const bId = normaliseName(g.players?.black?.user?.id ?? g.players?.black?.user?.name ?? '');
    const playerColor: Color | null = wId === me ? 'white' : bId === me ? 'black' : null;
    const headers = parseHeaders(g.pgn);
    out.push({
      pgn: g.pgn.trim(),
      white,
      black,
      result: headers.Result && headers.Result !== '*' ? headers.Result : lichessResult(g),
      playerColor,
      playedAt: g.createdAt ? new Date(g.createdAt).toISOString() : pgnDateToIso(headers.UTCDate, headers.UTCTime),
      opening: g.opening?.name ?? openingFromTags(headers) ?? openingOfPgn(g.pgn),
      url: `https://lichess.org/${g.id}`,
      speed: g.speed ?? null,
    });
  }
  return out;
}

export function lichessGamesUrl(username: string, max: number): string {
  const params = new URLSearchParams({
    max: String(max),
    pgnInJson: 'true',
    opening: 'true',
    clocks: 'false',
    evals: 'false',
    moves: 'true',
    tags: 'true',
  });
  return `https://lichess.org/api/games/user/${encodeURIComponent(username.trim())}?${params.toString()}`;
}

/** Fetch the most recent `max` games of a Lichess user (newest first). */
export async function fetchLichessGames(
  username: string,
  opts: { max?: number; signal?: AbortSignal; fetchFn?: FetchLike } = {},
): Promise<RemoteGame[]> {
  if (!isValidUsername(username)) throw new ImportError('Nome de usuário inválido.');
  const max = Math.min(Math.max(opts.max ?? 20, 1), 100);
  const body = await getText(opts.fetchFn ?? defaultFetch, lichessGamesUrl(username, max), 'Lichess', {
    headers: { Accept: 'application/x-ndjson' },
    signal: opts.signal,
  });
  return parseLichessNdjson(body, username);
}

// ---------------------------------------------------------------- Chess.com

interface ChessComPlayer {
  username?: string;
  rating?: number;
  result?: string;
}

interface ChessComGame {
  url?: string;
  pgn?: string;
  end_time?: number;
  rules?: string;
  time_class?: string;
  white?: ChessComPlayer;
  black?: ChessComPlayer;
  eco?: string;
}

/** Parse `GET /pub/player/{user}/games/archives` → archive URLs (oldest first). */
export function parseChessComArchives(body: string): string[] {
  try {
    const json = JSON.parse(body) as { archives?: unknown };
    return Array.isArray(json.archives) ? json.archives.filter((a): a is string => typeof a === 'string') : [];
  } catch {
    throw new ImportError('Resposta inesperada do Chess.com.');
  }
}

const CHESSCOM_DRAWS = new Set(['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient']);

function chessComResult(g: ChessComGame): string {
  if (g.white?.result === 'win') return '1-0';
  if (g.black?.result === 'win') return '0-1';
  if (CHESSCOM_DRAWS.has(g.white?.result ?? '') || CHESSCOM_DRAWS.has(g.black?.result ?? '')) return '1/2-1/2';
  return '*';
}

/** Parse a monthly archive body (`{ games: [...] }`), newest first. */
export function parseChessComMonth(body: string, username: string): RemoteGame[] {
  let json: { games?: ChessComGame[] };
  try {
    json = JSON.parse(body) as { games?: ChessComGame[] };
  } catch {
    throw new ImportError('Resposta inesperada do Chess.com.');
  }
  const me = normaliseName(username);
  const games = Array.isArray(json.games) ? json.games : [];
  const out: RemoteGame[] = [];
  for (const g of games) {
    if (g.rules && g.rules !== 'chess') continue;
    if (!g.pgn || !g.pgn.trim()) continue;
    const headers = parseHeaders(g.pgn);
    const white = g.white?.username ?? headers.White ?? '?';
    const black = g.black?.username ?? headers.Black ?? '?';
    const playerColor: Color | null =
      normaliseName(white) === me ? 'white' : normaliseName(black) === me ? 'black' : null;
    const tagResult = headers.Result;
    out.push({
      pgn: g.pgn.trim(),
      white,
      black,
      result: tagResult && tagResult !== '*' ? tagResult : chessComResult(g),
      playerColor,
      playedAt: g.end_time ? new Date(g.end_time * 1000).toISOString() : pgnDateToIso(headers.UTCDate ?? headers.Date, headers.UTCTime),
      opening: openingFromTags({ ...headers, ...(g.eco && !headers.ECOUrl ? { ECOUrl: g.eco } : {}) }) ?? openingOfPgn(g.pgn),
      url: g.url ?? headers.Link ?? null,
      speed: g.time_class ?? null,
    });
  }
  return out.sort((a, b) => (b.playedAt ?? '').localeCompare(a.playedAt ?? ''));
}

/** Fetch the most recent `max` games of a Chess.com user, walking back up to `maxMonths` archives. */
export async function fetchChessComGames(
  username: string,
  opts: { max?: number; maxMonths?: number; signal?: AbortSignal; fetchFn?: FetchLike } = {},
): Promise<RemoteGame[]> {
  if (!isValidUsername(username)) throw new ImportError('Nome de usuário inválido.');
  const fetchFn = opts.fetchFn ?? defaultFetch;
  const max = Math.min(Math.max(opts.max ?? 20, 1), 100);
  const maxMonths = Math.max(opts.maxMonths ?? 3, 1);
  const user = encodeURIComponent(username.trim().toLowerCase());
  const archives = parseChessComArchives(
    await getText(fetchFn, `https://api.chess.com/pub/player/${user}/games/archives`, 'Chess.com', { signal: opts.signal }),
  );
  if (archives.length === 0) return [];
  const out: RemoteGame[] = [];
  for (const url of archives.slice(-maxMonths).reverse()) {
    const month = parseChessComMonth(await getText(fetchFn, url, 'Chess.com', { signal: opts.signal }), username);
    out.push(...month);
    if (out.length >= max) break;
  }
  return out.slice(0, max);
}
