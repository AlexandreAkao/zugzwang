import { getLines, getVariationTree, flattenVariations } from './lines.ts';
import { isDue, isNew, type ProgressMap } from './srs.ts';
import type { Opening, OpeningLine } from './types.ts';

/** How the opponent should play during training. */
export type TrainingSelection =
  | { mode: 'random' }
  | { mode: 'variation'; key: string }
  | { mode: 'custom'; lineIds: string[] };

/** Lines the opponent may choose from under a selection (never empty for a valid selection). */
export function resolveSelection(opening: Opening, selection: TrainingSelection): OpeningLine[] {
  const lines = getLines(opening);
  if (selection.mode === 'random') return lines;
  let ids: Set<string>;
  if (selection.mode === 'variation') {
    const found = flattenVariations(getVariationTree(opening)).find(({ node }) => node.key === selection.key);
    ids = new Set(found?.node.lineIds ?? []);
  } else {
    ids = new Set(selection.lineIds);
  }
  return lines.filter((l) => ids.has(l.id));
}

/** Review priority multiplier: due lines first, then new ones. */
export function priorityFactor(progressMap: ProgressMap, lineId: string, today: string): number {
  const p = progressMap[lineId];
  if (isDue(p, today)) return 3;
  if (isNew(p)) return 2;
  return 1;
}

export interface PickOptions {
  progress?: ProgressMap;
  today?: string;
  rng?: () => number;
  /** Avoid repeating this line when there is another option. */
  previousId?: string | null;
}

/**
 * Weighted-random choice of the next line: popularity weight (the opponent's
 * "realistic" choice) times a spaced-repetition priority factor.
 */
export function pickNextLine(candidates: readonly OpeningLine[], options: PickOptions = {}): OpeningLine | undefined {
  if (candidates.length === 0) return undefined;
  const { progress, today, rng = Math.random, previousId } = options;
  const pool = candidates.length > 1 && previousId ? candidates.filter((l) => l.id !== previousId) : [...candidates];
  const weights = pool.map((l) => {
    const base = l.weight > 0 ? l.weight : 1e-6;
    return progress && today ? base * priorityFactor(progress, l.id, today) : base;
  });
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rng() * total;
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];
    if (r < 0) return pool[i];
  }
  return pool[pool.length - 1];
}

/** State of a single training run through one line. */
export interface TrainerState {
  /** Index of the next move to play in `line.sans`. */
  ply: number;
  /** Plies where the user erred or asked for a hint or the solution (each counted once). */
  mistakePlies: number[];
  /** Last wrong SAN at the current ply, if any. */
  lastWrong: string | null;
  hintShown: boolean;
  /** The repertoire move is drawn on the board, at the user's request. */
  solutionShown: boolean;
  done: boolean;
}

export function initialTrainerState(): TrainerState {
  return { ply: 0, mistakePlies: [], lastWrong: null, hintShown: false, solutionShown: false, done: false };
}

function markMistake(state: TrainerState): number[] {
  return state.mistakePlies.includes(state.ply) ? state.mistakePlies : [...state.mistakePlies, state.ply];
}

function advance(state: TrainerState, line: OpeningLine): TrainerState {
  const ply = state.ply + 1;
  return { ...state, ply, lastWrong: null, hintShown: false, solutionShown: false, done: ply >= line.sans.length };
}

export function expectedSan(state: TrainerState, line: OpeningLine): string | undefined {
  return line.sans[state.ply];
}

/** Applies the user's move; wrong moves count as a mistake once per ply and do not advance. */
export function applyUserMove(state: TrainerState, line: OpeningLine, san: string): { state: TrainerState; correct: boolean } {
  if (state.done) return { state, correct: false };
  if (line.sans[state.ply] === san) return { state: advance(state, line), correct: true };
  return { state: { ...state, lastWrong: san, mistakePlies: markMistake(state) }, correct: false };
}

export function applyOpponentMove(state: TrainerState, line: OpeningLine): TrainerState {
  if (state.done) return state;
  return advance(state, line);
}

/** Showing the piece to move counts as a mistake for this ply. */
export function revealHint(state: TrainerState): TrainerState {
  if (state.done) return state;
  return { ...state, hintShown: true, mistakePlies: markMistake(state) };
}

/** Showing the repertoire move counts as a mistake for this ply, once, like the hint. */
export function revealSolution(state: TrainerState): TrainerState {
  if (state.done) return state;
  return { ...state, solutionShown: true, mistakePlies: markMistake(state) };
}

export function mistakesOf(state: TrainerState): number {
  return state.mistakePlies.length;
}
