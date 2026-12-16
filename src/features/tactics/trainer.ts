import { Chess, type Move } from 'chess.js';
import type { LocalizedText } from '../../i18n/index.ts';
import { localDay } from '../../lib/backup.ts';
import { uciToMove } from '../../lib/chess.ts';
import { loadJSON, saveJSON } from '../../lib/storage.ts';
import type { Puzzle } from './puzzles.ts';
import { themeFromParam } from './themes.ts';

export const STATS_KEY = 'tactics:stats';
export const INITIAL_RATING = 1500;
const RECENT_LIMIT = 300;
const REVIEW_LIMIT = 200;

export type Difficulty = 'auto' | 'easy' | 'medium' | 'hard';

/** `label`/`description` are LocalizedText: pick with `tx()`. */
export const DIFFICULTIES: Array<{ id: Difficulty; label: LocalizedText; description: LocalizedText; range?: [number, number] }> = [
  {
    id: 'auto',
    label: { 'pt-BR': 'Automático', en: 'Automatic' },
    description: { 'pt-BR': 'Problemas próximos do seu rating.', en: 'Puzzles close to your rating.' },
  },
  {
    id: 'easy',
    label: { 'pt-BR': 'Fácil', en: 'Easy' },
    description: { 'pt-BR': 'Rating até 1300.', en: 'Rating up to 1300.' },
    range: [0, 1300],
  },
  {
    id: 'medium',
    label: { 'pt-BR': 'Médio', en: 'Medium' },
    description: { 'pt-BR': 'Rating de 1300 a 1700.', en: 'Rating from 1300 to 1700.' },
    range: [1300, 1700],
  },
  {
    id: 'hard',
    label: { 'pt-BR': 'Difícil', en: 'Hard' },
    description: { 'pt-BR': 'Rating acima de 1700.', en: 'Rating above 1700.' },
    range: [1700, 9999],
  },
];

export interface PuzzleFilters {
  theme: string; // 'all' or a theme key
  difficulty: Difficulty;
}

export const DEFAULT_FILTERS: PuzzleFilters = { theme: 'all', difficulty: 'auto' };

/**
 * Filters to start with: the saved ones, with the theme replaced by the
 * `?theme=` URL parameter when present (an unknown theme falls back to 'all').
 * A theme coming from the URL is not saved until the user changes a filter.
 */
export function initialFilters(saved: Partial<PuzzleFilters> | null, themeParam: string | null): PuzzleFilters {
  const filters: PuzzleFilters = { ...DEFAULT_FILTERS, ...(saved ?? {}) };
  const theme = themeFromParam(themeParam);
  return theme === null ? filters : { ...filters, theme };
}

interface MistakeReview {
  id: string;
  box: number;
  due: string; // Local YYYY-MM-DD
}

export interface TacticsStats {
  rating: number;
  played: number;
  solved: number;
  streak: number;
  bestStreak: number;
  themes: Record<string, { attempts: number; solved: number }>;
  recent: Array<{ id: string; ok: boolean; at: string }>;
  /** In order of first failure, oldest first. */
  reviews?: MistakeReview[];
}

/** solved = clean solve; assisted = solved after using a hint (no rating change); failed = wrong move or solution viewed. */
export type PuzzleOutcome = 'solved' | 'assisted' | 'failed';

export function emptyStats(rating = INITIAL_RATING): TacticsStats {
  return { rating, played: 0, solved: 0, streak: 0, bestStreak: 0, themes: {}, recent: [] };
}

/** The saved stats over the defaults; a field whose default is a number keeps it unless the saved value is a finite number. */
export function loadSavedStats(): TacticsStats | null {
  const s = loadJSON<Partial<TacticsStats> | null>(STATS_KEY, null);
  if (!s) return null;
  const defaults = emptyStats();
  const stats: TacticsStats = { ...defaults, ...s };
  for (const key of Object.keys(defaults) as (keyof TacticsStats)[]) {
    if (typeof defaults[key] === 'number' && !Number.isFinite(stats[key])) Object.assign(stats, { [key]: defaults[key] });
  }
  return stats;
}

export function loadStats(): TacticsStats {
  return loadSavedStats() ?? emptyStats();
}

export function saveStats(stats: TacticsStats): void {
  saveJSON(STATS_KEY, stats);
}

/** Side the user plays: the opposite of the side to move in the puzzle FEN (that side plays the setup move). */
export function userColor(p: Puzzle): 'white' | 'black' {
  return p.fen.split(' ')[1] === 'w' ? 'black' : 'white';
}

export function tryUciMove(fen: string, uci: string): Move | null {
  try {
    return new Chess(fen).move(uciToMove(uci));
  } catch {
    return null;
  }
}

/** Applies a UCI move to a FEN; returns the new FEN or null if illegal. */
export function applyUci(fen: string, uci: string): string | null {
  return tryUciMove(fen, uci)?.after ?? null;
}

/**
 * Whether `uci` is accepted at solution index `ply` (an odd index — user moves).
 * Any move that checkmates is accepted, as on Lichess.
 */
export function isCorrectMove(p: Puzzle, ply: number, fen: string, uci: string): boolean {
  if (uci === p.moves[ply]) return true;
  try {
    const chess = new Chess(fen);
    chess.move(uciToMove(uci));
    return chess.isCheckmate();
  } catch {
    return false;
  }
}

export function expectedScore(rating: number, puzzleRating: number): number {
  return 1 / (1 + 10 ** ((puzzleRating - rating) / 400));
}

/** Elo-style update: larger K while provisional (first 30 puzzles). */
export function ratingDelta(stats: Pick<TacticsStats, 'rating' | 'played'>, puzzleRating: number, won: boolean): number {
  const k = stats.played < 30 ? 48 : 24;
  return Math.round(k * ((won ? 1 : 0) - expectedScore(stats.rating, puzzleRating)));
}

function scheduleReview(id: string, box: number, days: number, now: Date): MistakeReview {
  const due = localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() + days));
  return { id, box, due };
}

export function dueReviews(stats: TacticsStats, now = new Date()): MistakeReview[] {
  const today = localDay(now);
  return (stats.reviews ?? []).filter((review) => review.due <= today);
}

export function recordAttempt(stats: TacticsStats, p: Puzzle, outcome: PuzzleOutcome, now = new Date()): { stats: TacticsStats; delta: number } {
  const queue = stats.reviews ?? [];
  const review = queue.find((entry) => entry.id === p.id);
  if (review) {
    const box = outcome === 'failed' ? 1 : outcome === 'assisted' ? review.box : review.box + 1;
    const days = outcome !== 'solved' ? 1 : box === 2 ? 3 : 7;
    const reviews = box > 3
      ? queue.filter((entry) => entry !== review)
      : queue.map((entry) => entry === review ? scheduleReview(p.id, box, days, now) : entry);
    return { stats: { ...stats, reviews }, delta: 0 };
  }

  const delta = outcome === 'assisted' ? 0 : ratingDelta(stats, p.rating, outcome === 'solved');
  const clean = outcome === 'solved';
  const themes = { ...stats.themes };
  for (const t of p.themes) {
    const prev = themes[t] ?? { attempts: 0, solved: 0 };
    themes[t] = { attempts: prev.attempts + 1, solved: prev.solved + (clean ? 1 : 0) };
  }
  const streak = outcome === 'solved' ? stats.streak + 1 : outcome === 'failed' ? 0 : stats.streak;
  return {
    delta,
    stats: {
      reviews: outcome === 'failed' ? [...queue, scheduleReview(p.id, 1, 1, now)].slice(-REVIEW_LIMIT) : queue,
      rating: Math.max(400, Math.min(3000, stats.rating + delta)),
      played: stats.played + 1,
      solved: stats.solved + (clean ? 1 : 0),
      streak,
      bestStreak: Math.max(stats.bestStreak, streak),
      themes,
      recent: [...stats.recent, { id: p.id, ok: clean, at: now.toISOString() }].slice(-RECENT_LIMIT),
    },
  };
}

export function filterPuzzles(puzzles: Puzzle[], filters: PuzzleFilters, rating: number): Puzzle[] {
  const byTheme = filters.theme === 'all' ? puzzles : puzzles.filter((p) => p.themes.includes(filters.theme));
  const diff = DIFFICULTIES.find((d) => d.id === filters.difficulty);
  if (diff?.range) {
    const [lo, hi] = diff.range;
    return byTheme.filter((p) => p.rating >= lo && p.rating < hi);
  }
  // Automatic: widen the window around the user's rating until there are enough candidates.
  for (let w = 200; w <= 1600; w += 200) {
    const near = byTheme.filter((p) => Math.abs(p.rating - rating) <= w);
    if (near.length >= 8) return near;
  }
  return byTheme;
}

/** Due mistakes take priority. Only new puzzles use the difficulty and recent-history filters. */
export function pickPuzzle(
  puzzles: Puzzle[],
  filters: PuzzleFilters,
  stats: TacticsStats,
  excludeId?: string,
  random: () => number = Math.random,
): Puzzle | null {
  const due = dueReviews(stats).sort((a, b) => a.due.localeCompare(b.due));
  if (due.length) {
    const bank = new Map(puzzles.map((p) => [p.id, p]));
    for (const { id } of due) {
      const p = bank.get(id);
      if (p && id !== excludeId && (filters.theme === 'all' || p.themes.includes(filters.theme))) return p;
    }
  }
  const queued = new Set(stats.reviews?.map((r) => r.id));
  const available = queued.size ? puzzles.filter((p) => !queued.has(p.id)) : puzzles;
  const candidates = filterPuzzles(available, filters, stats.rating).filter((p) => p.id !== excludeId);
  if (candidates.length === 0) return null;
  const recent = new Set(stats.recent.map((r) => r.id));
  const fresh = candidates.filter((p) => !recent.has(p.id));
  const pool = fresh.length > 0 ? fresh : candidates;
  return pool[Math.floor(random() * pool.length)];
}
