import type { LocalizedText } from '../../../i18n/index.ts';

export type { LocalizedText };

/** Side of the board the user plays in a course. */
export type Side = 'white' | 'black';

/**
 * One move in an opening tree.
 *
 * Children of a node whose move was made by the opponent (or the root when the
 * user moves first) hold exactly one move: the user's repertoire move.
 * Children of a user move are the opponent's alternatives; when there is more
 * than one, every alternative carries a `name` so the user can select it.
 */
export interface MoveNode {
  /** Move in canonical SAN as produced by chess.js (with +/# suffixes). */
  san: string;
  /** Short explanation shown when this move is played. */
  comment?: LocalizedText;
  /** Variation name, required for opponent alternatives at a branch point. */
  name?: LocalizedText;
  /** Relative popularity used for weighted-random opponent choice (default 1). */
  weight?: number;
  children: MoveNode[];
}

export interface Trap {
  name: LocalizedText;
  description: LocalizedText;
  /** Optional SAN sequence from the course start position demonstrating it. */
  moves?: string[];
}

export interface Opening {
  id: string;
  /** Course name (en: the standard English opening name). */
  name: LocalizedText;
  eco: string;
  /** Side the user plays: white = "abertura", black = "defesa". */
  side: Side;
  description: LocalizedText;
  ideas: LocalizedText[];
  traps: Trap[];
  /** Optional custom start FEN (defaults to the standard initial position). */
  startFen?: string;
  /** Root moves (normally a single move). */
  tree: MoveNode[];
}

/** A full root-to-leaf path through an opening tree. */
export interface OpeningLine {
  /** Stable id: `${openingId}:${sans.join(' ')}`. */
  id: string;
  openingId: string;
  sans: string[];
  /** Variation names chosen along the path (outermost first). */
  names: LocalizedText[];
  /** Display name, e.g. "Dois Cavalos › Fried Liver" / "Two Knights › Fried Liver". */
  name: LocalizedText;
  /** Probability of reaching this line under weighted-random opponent play (lines of an opening sum to 1). */
  weight: number;
}
