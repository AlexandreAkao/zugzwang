/** Engine evaluation. ALWAYS from White's point of view (positive = good for White). */
export type Score = { type: 'cp' | 'mate'; value: number };

export interface EngineLine {
  multipv: number;
  depth: number;
  score: Score;
  /** Principal variation in UCI notation ("e2e4", "e7e8q"). */
  pv: string[];
}

export interface AnalysisResult {
  fen: string;
  depth: number;
  bestMove: string | null;
  /** Sorted by multipv (1 = best). */
  lines: EngineLine[];
}

/**
 * Moves that led to the searched position, so the engine sees repetitions (a
 * position that already occurred twice is a draw if it comes up again).
 */
export interface PositionHistory {
  /** Initial position: a FEN, or 'startpos' for the standard start. */
  start: string;
  /** Moves played from `start` in UCI notation; the last one reaches the searched position. */
  moves: string[];
}

export interface AnalyzeOptions {
  depth?: number;
  movetimeMs?: number;
  multiPv?: number;
  signal?: AbortSignal;
  onUpdate?: (partial: AnalysisResult) => void;
  /** Game history leading to `fen` (sent as `position … moves …`); without it only the FEN is sent. */
  history?: PositionHistory;
}

export interface PlayOptions {
  /** 0..20 (UCI "Skill Level"). */
  skillLevel?: number;
  /** Enables UCI_LimitStrength with this UCI_Elo. */
  elo?: number;
  movetimeMs?: number;
  /** Game history leading to `fen` (sent as `position … moves …`); without it only the FEN is sent. */
  history?: PositionHistory;
}

export interface ChessEngine {
  ready(): Promise<void>;
  /** Requests are serialized per instance. Aborting rejects with an Error named 'AbortError'. */
  analyze(fen: string, opts?: AnalyzeOptions): Promise<AnalysisResult>;
  /** Returns the engine's move in UCI notation, or null when there is no legal move. */
  bestMove(fen: string, opts?: PlayOptions): Promise<string | null>;
  /** Tells the engine a new game starts (`ucinewgame`); queued like any other request. */
  newGame(): Promise<void>;
  stop(): void;
  dispose(): void;
}
