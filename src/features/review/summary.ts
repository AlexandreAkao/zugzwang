import { listGames, type StoredGame } from '../../lib/games.ts';
import { entryFor } from './chances.ts';
import { buildPuzzles, drillStats, loadDrillStates, matchingDrills } from './drills.ts';
import { computeInsights, type PhaseStat, type Weakness } from './insights.ts';
import { loadIndex } from './store.ts';

export interface ReviewSummary {
  gamesReviewed: number;
  avgAccuracy: number | null;
  mistakesToDrill: number;
  /** (mistakes + misses + blunders) per reviewed game; null without reviewed games. */
  seriousPerGame: number | null;
  byPhase: PhaseStat[];
  weakness: Weakness | null;
  /** Drill puzzles in the weakness's phase; 0 without a weakness. */
  weaknessDrills: number;
  /** Reviewed games left out of the stats because the user's colour is unknown. */
  gamesWithoutColor: number;
  /** Reviewed games left out of the stats because they are against the bot. */
  gamesAgainstBot: number;
}

/**
 * Home-page summary. Accuracy, errors per game and the weakness count only the
 * user's own moves in games against people with a known `playerColor`;
 * `mistakesToDrill` = drill puzzles due now (new or scheduled), from every game. `games` defaults to every stored game.
 */
export function getReviewSummary(games: StoredGame[] = listGames()): ReviewSummary {
  const index = loadIndex();
  const insights = computeInsights(games, index, 0);
  const puzzles = buildPuzzles(games, index);
  const { mistake, miss, blunder } = insights.counts;
  return {
    gamesReviewed: games.filter((g) => entryFor(index, g)).length,
    avgAccuracy: insights.avgAccuracy,
    mistakesToDrill: drillStats(puzzles, loadDrillStates()).due,
    seriousPerGame: insights.games ? (mistake + miss + blunder) / insights.games : null,
    byPhase: insights.byPhase,
    weakness: insights.weakness,
    weaknessDrills: insights.weakness ? matchingDrills(puzzles, { phase: insights.weakness.phase }).length : 0,
    gamesWithoutColor: insights.gamesWithoutColor,
    gamesAgainstBot: insights.gamesAgainstBot,
  };
}
