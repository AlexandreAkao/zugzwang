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

export interface AnalyzeOptions {
  depth?: number;
  movetimeMs?: number;
  multiPv?: number;
  signal?: AbortSignal;
  onUpdate?: (partial: AnalysisResult) => void;
}

export interface PlayOptions {
  /** 0..20 (UCI "Skill Level"). */
  skillLevel?: number;
  /** Enables UCI_LimitStrength with this UCI_Elo. */
  elo?: number;
  movetimeMs?: number;
}

export interface ChessEngine {
  ready(): Promise<void>;
  /** Requests are serialized per instance. Aborting rejects with an Error named 'AbortError'. */
  analyze(fen: string, opts?: AnalyzeOptions): Promise<AnalysisResult>;
  /** Returns the engine's move in UCI notation, or null when there is no legal move. */
  bestMove(fen: string, opts?: PlayOptions): Promise<string | null>;
  stop(): void;
  dispose(): void;
}
