import { defineMessages, getLocale, type Locale } from '../i18n/index.ts';
import { uid } from './id.ts';
import { loadJSON, saveJSON } from './storage.ts';

export type GameSource = 'pgn' | 'lichess' | 'chesscom' | 'bot';

export interface StoredGame {
  id: string;
  pgn: string;
  white: string;
  black: string;
  /** PGN result: '1-0' | '0-1' | '1/2-1/2' | '*' */
  result: string;
  /** Which side the app user played, if known. */
  playerColor: 'white' | 'black' | null;
  source: GameSource;
  /** ISO date string (or anything Date.parse understands), if known. */
  playedAt: string | null;
  /** ISO date string set by saveGame. */
  importedAt: string;
  opening?: string | null;
  /** Clock readings imported separately for an existing PGN, indexed by ply minus one. */
  moveClockSeconds?: (number | null)[];
}

const KEY = 'games';

/** The stored rows; anything that is not an object (a hand-edited `null` or array, say) is skipped. */
function readAll(): StoredGame[] {
  const games = loadJSON<unknown>(KEY, []);
  return Array.isArray(games)
    ? games.filter((g): g is StoredGame => typeof g === 'object' && g !== null && !Array.isArray(g))
    : [];
}

function writeAll(games: StoredGame[]): boolean {
  return saveJSON(KEY, games);
}

function normalizePgn(pgn: string): string {
  return pgn.replace(/\r\n/g, '\n').trim();
}

function timeOf(g: StoredGame): number {
  // Accepts ISO strings and PGN-style "YYYY.MM.DD" dates; a date that is not a string counts as unknown.
  const playedAt: unknown = g.playedAt;
  const importedAt: unknown = g.importedAt;
  const played = typeof playedAt === 'string' ? Date.parse(playedAt.replace(/^(\d{4})\.(\d{2})\.(\d{2})/, '$1-$2-$3')) : NaN;
  if (!Number.isNaN(played)) return played;
  const imported = typeof importedAt === 'string' ? Date.parse(importedAt) : NaN;
  return Number.isNaN(imported) ? 0 : imported;
}

/** Count without sorting, so a malformed game cannot prevent a backup. */
export function countGames(): number {
  return readAll().length;
}

/** All stored games, newest first (by playedAt, falling back to importedAt). */
export function listGames(): StoredGame[] {
  return readAll().sort((a, b) => timeOf(b) - timeOf(a));
}

export function getGame(id: string): StoredGame | undefined {
  return readAll().find((g) => g.id === id);
}

/** Saves a game. If a game with the identical PGN exists, returns the existing one instead. Returns null if the write fails. */
export function saveGame(g: Omit<StoredGame, 'id' | 'importedAt'>): StoredGame | null {
  const games = readAll();
  const pgn = normalizePgn(g.pgn);
  const existing = games.find((x) => normalizePgn(x.pgn) === pgn);
  if (existing) return existing;
  const game: StoredGame = { ...g, pgn, id: uid(), importedAt: new Date().toISOString() };
  games.push(game);
  return writeAll(games) ? game : null;
}

export function updateGame(id: string, patch: Partial<StoredGame>): StoredGame | undefined {
  const games = readAll();
  const idx = games.findIndex((g) => g.id === id);
  if (idx === -1) return undefined;
  const updated: StoredGame = { ...games[idx], ...patch, id };
  games[idx] = updated;
  return writeAll(games) ? updated : undefined;
}

export function deleteGame(id: string): void {
  deleteGames([id]);
}

/** Deletes every listed game in one write; unknown ids are ignored. */
export function deleteGames(ids: Iterable<string>): void {
  const doomed = new Set(ids);
  if (doomed.size === 0) return;
  writeAll(readAll().filter((g) => !doomed.has(g.id)));
}

// ---------------------------------------------------------------- PGN export

const STARTS_WITH_TAG = /^\[\s*[A-Za-z0-9_]+\s+"/;
const ENDS_WITH_RESULT = /(?:^|\s)(?:1-0|0-1|1\/2-1\/2|\*)\s*$/;
const RESULTS = ['1-0', '0-1', '1/2-1/2', '*'];

function pgnTag(name: string, value: string): string {
  return `[${name} "${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"]`;
}

/** PGN date ("2024.03.05") of a stored date (ISO or already PGN-style); "????.??.??" when unknown. */
function pgnDate(date: string | null): string {
  if (!date) return '????.??.??';
  const m = /^(\d{4})[-.](\d{2})[-.](\d{2})/.exec(date);
  return m ? `${m[1]}.${m[2]}.${m[3]}` : '????.??.??';
}

/**
 * A stored game as a standalone PGN: games saved without tags get the Seven
 * Tag Roster (players, result and date from the stored game), and the movetext
 * always ends with a result so games can be concatenated safely.
 */
export function gameToPgn(game: StoredGame): string {
  const result = RESULTS.includes(game.result) ? game.result : '*';
  let pgn = normalizePgn(game.pgn);
  if (!STARTS_WITH_TAG.test(pgn)) {
    const tags: [string, string][] = [
      ['Event', '?'],
      ['Site', '?'],
      ['Date', pgnDate(game.playedAt)],
      ['Round', '?'],
      ['White', game.white],
      ['Black', game.black],
      ['Result', result],
    ];
    pgn = `${tags.map(([k, v]) => pgnTag(k, v)).join('\n')}\n\n${pgn}`;
  }
  if (!ENDS_WITH_RESULT.test(pgn)) pgn = `${pgn} ${result}`;
  return pgn;
}

/** Every game in one PGN file, oldest first, separated by blank lines. */
export function exportGamesPgn(games: readonly StoredGame[]): string {
  if (games.length === 0) return '';
  const ordered = [...games].sort((a, b) => timeOf(a) - timeOf(b));
  return `${ordered.map(gameToPgn).join('\n\n')}\n`;
}

/** The app's own player labels, written into saved games in the locale active at save time. */
export const playerLabels = defineMessages({
  'pt-BR': { you: 'Você', bot: (level: number | string) => `Stockfish nível ${level}` },
  en: { you: 'You', bot: (level) => `Stockfish level ${level}` },
});

const BOT_NAME = /^Stockfish (?:nível|level) (\d+)$/;

/**
 * Display form of a stored player name: the app's own labels ("Você"/"You",
 * "Stockfish nível N"/"Stockfish level N") follow the current locale; any other name passes through.
 */
export function displayPlayerName(name: string, locale: Locale = getLocale()): string {
  const labels = playerLabels[locale];
  if (name === playerLabels['pt-BR'].you || name === playerLabels.en.you) return labels.you;
  const bot = BOT_NAME.exec(name);
  return bot ? labels.bot(bot[1]) : name;
}
