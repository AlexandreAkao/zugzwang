import { listGames } from '../../lib/games.ts';
import { buildPuzzles, drillStats, loadDrillStates } from './drills.ts';
import { computeInsights } from './insights.ts';
import { loadIndex } from './store.ts';

export interface ReviewSummary {
  gamesReviewed: number;
  avgAccuracy: number | null;
  blundersPerGame: number | null;
  mistakesToDrill: number;
  topWeakness: string | null;
}

/**
 * Home-page summary. Accuracy, blunders per game and the top weakness count
 * only the user's own moves (games with a known `playerColor`);
 * `mistakesToDrill` = drill puzzles due now (new or scheduled).
 */
export function getReviewSummary(): ReviewSummary {
  const games = listGames();
  const index = loadIndex();
  const insights = computeInsights(games, index, 0);
  const due = drillStats(buildPuzzles(games, index), loadDrillStates()).due;
  return {
    gamesReviewed: games.filter((g) => index[g.id]).length,
    avgAccuracy: insights.avgAccuracy,
    blundersPerGame: insights.blundersPerGame,
    mistakesToDrill: due,
    topWeakness: insights.topWeakness,
  };
}
