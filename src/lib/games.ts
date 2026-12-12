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
}

const KEY = 'games';

function readAll(): StoredGame[] {
  const games = loadJSON<StoredGame[]>(KEY, []);
  return Array.isArray(games) ? games : [];
}

function writeAll(games: StoredGame[]): void {
  saveJSON(KEY, games);
}

function normalizePgn(pgn: string): string {
  return pgn.replace(/\r\n/g, '\n').trim();
}

function timeOf(g: StoredGame): number {
  // Accepts ISO strings and PGN-style "YYYY.MM.DD" dates.
  const played = g.playedAt ? Date.parse(g.playedAt.replace(/^(\d{4})\.(\d{2})\.(\d{2})/, '$1-$2-$3')) : NaN;
  if (!Number.isNaN(played)) return played;
  const imported = Date.parse(g.importedAt);
  return Number.isNaN(imported) ? 0 : imported;
}

/** All stored games, newest first (by playedAt, falling back to importedAt). */
export function listGames(): StoredGame[] {
  return readAll().sort((a, b) => timeOf(b) - timeOf(a));
}

export function getGame(id: string): StoredGame | undefined {
  return readAll().find((g) => g.id === id);
}

/** Saves a game. If a game with the identical PGN exists, returns the existing one instead. */
export function saveGame(g: Omit<StoredGame, 'id' | 'importedAt'>): StoredGame {
  const games = readAll();
  const pgn = normalizePgn(g.pgn);
  const existing = games.find((x) => normalizePgn(x.pgn) === pgn);
  if (existing) return existing;
  const game: StoredGame = { ...g, pgn, id: uid(), importedAt: new Date().toISOString() };
  games.push(game);
  writeAll(games);
  return game;
}

export function updateGame(id: string, patch: Partial<StoredGame>): StoredGame | undefined {
  const games = readAll();
  const idx = games.findIndex((g) => g.id === id);
  if (idx === -1) return undefined;
  const updated: StoredGame = { ...games[idx], ...patch, id };
  games[idx] = updated;
  writeAll(games);
  return updated;
}

export function deleteGame(id: string): void {
  writeAll(readAll().filter((g) => g.id !== id));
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
