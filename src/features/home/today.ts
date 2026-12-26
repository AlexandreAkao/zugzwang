import { formatDate, type Locale } from '../../i18n/index.ts';
import { listGames, type StoredGame } from '../../lib/games.ts';
import { paths } from '../../lib/paths.ts';
import { getOpeningsSummary, type OpeningsSummary } from '../openings/summary.ts';
import { getReviewSummary, type ReviewSummary } from '../review/summary.ts';
import { getTacticsSummary, type TacticsSummary } from '../tactics/summary.ts';
import { INITIAL_RATING } from '../tactics/trainer.ts';

export type TrainingQueue = 'openings' | 'drills' | 'tactics';

export interface TodayData {
  openings: OpeningsSummary;
  review: ReviewSummary;
  tactics: TacticsSummary;
  games: StoredGame[];
}

const EMPTY_OPENINGS: OpeningsSummary = { linesLearned: 0, linesTotal: 0, dueForReview: 0, linesStarted: 0 };
const EMPTY_REVIEW: ReviewSummary = {
  gamesReviewed: 0,
  avgAccuracy: null,
  mistakesToDrill: 0,
  seriousPerGame: null,
  byPhase: [],
  weakness: null,
  weaknessDrills: 0,
  gamesWithoutColor: 0,
  gamesAgainstBot: 0,
};
const EMPTY_TACTICS: TacticsSummary = { rating: INITIAL_RATING, played: 0, solved: 0, streak: 0, bestStreak: 0, accuracy: null };

function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

/** Old or hand-edited rows can lack the fields every view reads; they are left out. */
function isStoredGame(g: unknown): g is StoredGame {
  if (typeof g !== 'object' || g === null) return false;
  const r = g as Record<string, unknown>;
  return (
    [r.id, r.white, r.black, r.result, r.importedAt].every((v) => typeof v === 'string') &&
    (typeof r.playedAt === 'string' || r.playedAt === null || r.playedAt === undefined)
  );
}

/** Everything the Home page shows; each part falls back to its empty value if reading it fails. */
export function loadToday(): TodayData {
  const games = safe(() => listGames().filter(isStoredGame), []);
  return {
    openings: safe(getOpeningsSummary, EMPTY_OPENINGS),
    review: safe(() => getReviewSummary(games), EMPTY_REVIEW),
    tactics: safe(getTacticsSummary, EMPTY_TACTICS),
    games,
  };
}

/** The first queue with work, in the order the day's training goes through them. */
export function firstQueue(d: TodayData): TrainingQueue {
  if (d.openings.dueForReview > 0) return 'openings';
  if (d.review.mistakesToDrill > 0) return 'drills';
  return 'tactics';
}

export function queuePath(q: TrainingQueue): string {
  switch (q) {
    case 'openings':
      return paths.openingsReview();
    case 'drills':
      return paths.reviewTrain();
    case 'tactics':
      return paths.tactics();
  }
}

export function isFirstVisit(d: TodayData): boolean {
  return d.games.length === 0 && d.openings.linesStarted === 0 && d.tactics.played === 0;
}

/** "Terça-feira, 15 de dezembro" / "Tuesday, December 15". */
export function todayLabel(date: Date, locale: Locale): string {
  const text = formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' }, locale);
  return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
}
