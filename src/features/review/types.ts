import type { EngineLine, Score } from '../../engine/types';
import type { GameCurve } from './ratingCurve.ts';

export type Color = 'white' | 'black';
export type ByColor<T> = { white: T; black: T };

/**
 * Move quality buckets, chess.com style (localized labels live in `labels.ts`).
 * The six lichess buckets (best … blunder) come from `judgeMove`; `classifyMove`
 * (moveClass.ts) refines them into book, forced, brilliant, great and miss.
 */
export type MoveClass =
  | 'book'
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'inaccuracy'
  | 'mistake'
  | 'miss'
  | 'blunder'
  | 'forced';
/** Display order (chess.com review summary order; forced last). */
export const MOVE_CLASSES: MoveClass[] = [
  'brilliant',
  'great',
  'best',
  'excellent',
  'good',
  'book',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
  'forced',
];
/** Classes that count as an error for insights/drills. */
export const ERROR_CLASSES: MoveClass[] = ['inaccuracy', 'mistake', 'miss', 'blunder'];
/** Errors serious enough to become drills and "worst positions". */
export const SERIOUS_CLASSES: MoveClass[] = ['mistake', 'miss', 'blunder'];

export type Phase = 'opening' | 'middlegame' | 'endgame';
export const PHASES: Phase[] = ['opening', 'middlegame', 'endgame'];

export type PieceKind = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

/** Recurring mistake motifs detected by the explanation heuristics. */
export type Motif =
  | 'hanging_piece'
  | 'material_loss'
  | 'bad_trade'
  | 'missed_mate'
  | 'allowed_mate'
  | 'lost_advantage'
  | 'missed_tactic';

/**
 * Locale-independent explanation of a reviewed move: a reason code plus its
 * parameters. Text is rendered at display time (`renderReason` in `explain.ts`),
 * so stored reviews work in every language. `text` carries a legacy line that
 * could not be parsed back into a code (shown verbatim).
 */
export type Reason =
  | { code: 'allowed_mate'; n: number }
  | { code: 'missed_mate'; n: number; san: string | null }
  | { code: 'hanging_piece'; piece: PieceKind; square: string }
  | { code: 'bad_trade'; san: string; pawns: number }
  | { code: 'material_loss'; pawns: number }
  | { code: 'missed_tactic'; san: string | null; pawns: number }
  | { code: 'lost_advantage'; worse: boolean }
  | { code: 'equal_to_lost' }
  | { code: 'best_was'; san: string }
  | { code: 'text'; text: string };

export type TerminalKind = 'checkmate' | 'draw';

/** Engine evaluation of one position of the game (stored, compact). */
export interface PositionEval {
  fen: string;
  /** White's point of view. For a checkmate position the value is irrelevant (see `terminal`). */
  score: Score;
  depth: number;
  bestMove: string | null;
  /** MultiPV lines (pv truncated). */
  lines: EngineLine[];
  terminal?: TerminalKind;
}

export interface ReviewSettings {
  /** Fixed search depth per position; used when `movetimeMs` is null. */
  depth: number;
  /** Fixed think time per position (ms). Takes precedence over depth when set. */
  movetimeMs: number | null;
  multiPv: number;
}

export const DEFAULT_SETTINGS: ReviewSettings = { depth: 14, movetimeMs: null, multiPv: 2 };

/** Raw engine analysis cached per game in storage (`review:analysis:<gameId>`). */
export interface StoredAnalysis {
  version: 1;
  gameId: string;
  pgnHash: string;
  analyzedAt: string;
  settings: ReviewSettings;
  positions: PositionEval[];
}

export interface MoveReview {
  /** 1-based ply index into the game. */
  ply: number;
  moveNumber: number;
  color: Color;
  san: string;
  uci: string;
  piece: PieceKind;
  captured?: PieceKind;
  from: string;
  to: string;
  fenBefore: string;
  fenAfter: string;
  /** White POV. */
  evalBefore: Score;
  evalAfter: Score;
  terminalAfter?: TerminalKind;
  /** Win% (0..100) for the side that moved. */
  winBefore: number;
  winAfter: number;
  winLoss: number;
  /** Win% before/after and the loss on the mover's rating curve (equal to the objective ones without ratings). */
  ratedWinBefore: number;
  ratedWinAfter: number;
  ratedWinLoss: number;
  /** Pawn-unit material the move gives up (`materialLost` in moveClass.ts). */
  materialLost: number;
  accuracy: number;
  classification: MoveClass;
  /** Engine-only (lichess) bucket before the book/forced/brilliant/great/miss refinements. */
  judged: MoveClass;
  /** Mover had mate in N before this move and lost it. */
  missedMate: number | null;
  /** After this move the opponent has mate in N. */
  allowedMate: number | null;
  bestMove: string | null;
  bestSan: string | null;
  bestLineSan: string[];
  /** Engine's best reply line after the played move (SAN). */
  replyLineSan: string[];
  /** UCI moves from the pre-move MultiPV within ~2 win% of the best move. */
  goodMoves: string[];
  phase: Phase;
  motifs: Motif[];
  reasons: Reason[];
  /** `reasons` rendered in the current locale (computed on access). */
  readonly explanation: string[];
}

export interface GameReview {
  gameId: string;
  analyzedAt: string;
  settings: ReviewSettings;
  startFen: string;
  /** Raw engine evaluations (as stored). */
  positions: PositionEval[];
  /** Reconciled evaluation per position (see `reconcileGame`), used for judging and display. */
  evals: Pick<PositionEval, 'score' | 'terminal' | 'fen'>[];
  /** White win% per position from `evals`. */
  whiteWins: number[];
  /** White win% per position on the game's average rating curve; the eval graph reads this. Accuracy stays on `whiteWins`. */
  graphWins: number[];
  /** Rating curve the review was built on. */
  curve: GameCurve;
  moves: MoveReview[];
  accuracy: ByColor<number | null>;
  counts: ByColor<Record<MoveClass, number>>;
  /** Number of moves each side played per phase. */
  phaseMoves: ByColor<Record<Phase, number>>;
  /** Ply (1-based) where middlegame / endgame starts, null when never reached. */
  phaseStart: { middlegame: number | null; endgame: number | null };
  /** Whether Book moves were detected (the opening book was available). */
  withBook: boolean;
}

/** Compact per-move record kept in the review index for insights and drills. */
export interface MistakeRecord {
  ply: number;
  moveNumber: number;
  color: Color;
  san: string;
  uci: string;
  piece: PieceKind;
  classification: MoveClass;
  phase: Phase;
  motifs: Motif[];
  winLoss: number;
  winBefore: number;
  winAfter: number;
  /** Objective engine-only bucket (`MoveReview.judged`). Absent on entries older than classifier 5. */
  judged?: MoveClass;
  /** Material the move gives up. Absent on entries older than classifier 5. */
  materialLost?: number;
  /** Win% loss on the mover's rating curve. Absent on entries older than classifier 5. */
  ratedWinLoss?: number;
  fenBefore: string;
  evalBefore: Score;
  evalAfter: Score;
  bestMove: string | null;
  bestSan: string | null;
  bestLineSan: string[];
  goodMoves: string[];
  missedMate: number | null;
  allowedMate: number | null;
  /** Explanation codes (current format). Read through `recordReasons`. */
  reasons?: Reason[];
  /** Legacy (pre-i18n) pt-BR explanation lines; parsed back into reasons on read. */
  explanation?: string[];
}

/** What a chance offered: a mate, a piece or other material, or something else. */
export type ChanceKind = 'mate' | 'material' | 'other';
export const CHANCE_KINDS: ChanceKind[] = ['material', 'mate', 'other'];

/** A serious mistake by the opponent that left the player well ahead (see `chances.ts`). */
export interface ChanceRecord {
  /** The opponent's move. */
  ply: number;
  kind: ChanceKind;
  /** The reply was not a serious mistake. */
  taken: boolean;
}

/** Per-game summary stored in `review:index` (fast insights without re-deriving). */
export interface ReviewIndexEntry {
  gameId: string;
  analyzedAt: string;
  plies: number;
  accuracy: ByColor<number | null>;
  counts: ByColor<Record<MoveClass, number>>;
  phaseMoves: ByColor<Record<Phase, number>>;
  /** Inaccuracies, mistakes, misses and blunders of `mistakesOf`, or of both colors without it. */
  mistakes: MistakeRecord[];
  /** The user's color when the entry was written; absent when it was unknown. */
  mistakesOf?: Color;
  /** The chances each color got from the other's mistakes. Absent on entries older than data version 3. */
  chances?: ByColor<ChanceRecord[]>;
  /**
   * Classifier generation the entry was built with (see `CLASSIFIER_VERSION` in
   * `analyze.ts`): missing = six lichess buckets only, 1 = chess.com classes
   * without the opening book, 2 = with the book, 3 and 4 = the same (without /
   * with the book) once threefold repetition became a terminal draw, 5 and 6
   * = the classes by rating (without / with the book). Older
   * entries are rebuilt from the cached evaluations (no re-analysis).
   */
  classifier?: number;
}

export function emptyClassCounts(): Record<MoveClass, number> {
  return {
    book: 0,
    brilliant: 0,
    great: 0,
    best: 0,
    excellent: 0,
    good: 0,
    inaccuracy: 0,
    mistake: 0,
    miss: 0,
    blunder: 0,
    forced: 0,
  };
}

export function emptyPhaseCounts(): Record<Phase, number> {
  return { opening: 0, middlegame: 0, endgame: 0 };
}
