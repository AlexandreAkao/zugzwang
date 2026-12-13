import type { EngineLine, PositionHistory, Score } from './types.ts';

export type Color = 'w' | 'b';

export interface ParsedInfo extends EngineLine {
  /** Set when the score is only a bound (aspiration window fail-high/low). */
  bound?: 'lower' | 'upper';
}

/** Side to move from a FEN string ('w' when missing/invalid). */
export function sideToMove(fen: string): Color {
  return fen.trim().split(/\s+/)[1] === 'b' ? 'b' : 'w';
}

/**
 * Converts a UCI score (relative to the side to move) into White's point of view.
 * "mate 0" means the side to move is already checkmated; it is reported as mate -1
 * (White is mated) or mate +1 (Black is mated) so the sign always shows the winner.
 */
export function normalizeScore(raw: Score, turn: Color): Score {
  if (raw.type === 'mate' && raw.value === 0) {
    return { type: 'mate', value: turn === 'w' ? -1 : 1 };
  }
  const value = turn === 'b' ? -raw.value : raw.value;
  return { type: raw.type, value: value === 0 ? 0 : value };
}

/** Parses an `info ... score ... pv ...` line. Returns null for lines without a score (currmove, string, ...). */
export function parseInfoLine(line: string, turn: Color): ParsedInfo | null {
  const tokens = line.trim().split(/\s+/);
  if (tokens[0] !== 'info') return null;
  let depth: number | null = null;
  let multipv = 1;
  let score: Score | null = null;
  let bound: ParsedInfo['bound'];
  let pv: string[] = [];
  for (let i = 1; i < tokens.length; i++) {
    const t = tokens[i];
    if (t === 'string') return null;
    if (t === 'depth') depth = Number(tokens[++i]);
    else if (t === 'multipv') multipv = Number(tokens[++i]);
    else if (t === 'score') {
      const type = tokens[++i];
      const value = Number(tokens[++i]);
      if ((type === 'cp' || type === 'mate') && Number.isFinite(value)) score = { type, value };
      if (tokens[i + 1] === 'lowerbound' || tokens[i + 1] === 'upperbound') {
        bound = tokens[++i] === 'lowerbound' ? 'lower' : 'upper';
      }
    } else if (t === 'pv') {
      pv = tokens.slice(i + 1);
      break;
    }
  }
  if (depth === null || !Number.isFinite(depth) || !score) return null;
  const parsed: ParsedInfo = { multipv, depth, score: normalizeScore(score, turn), pv };
  if (bound) parsed.bound = bound;
  return parsed;
}

/** Parses `bestmove e2e4 ponder e7e5`. Returns undefined if not a bestmove line, null for "(none)". */
export function parseBestMove(line: string): string | null | undefined {
  const m = /^bestmove\s+(\S+)/.exec(line.trim());
  if (!m) return undefined;
  return m[1] === '(none)' || m[1] === '0000' ? null : m[1];
}

const START_POSITION = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const UCI_MOVE = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

/**
 * UCI `position` command for `fen`. With a history it sends the initial position
 * plus the moves (`position startpos moves e2e4 …` or `position fen <start> moves …`),
 * so the engine knows which positions already occurred. Without moves, or when the
 * history is malformed, it falls back to `position fen <fen>`.
 */
export function positionCommand(fen: string, history?: PositionHistory | null): string {
  if (history && history.moves.length > 0 && history.moves.every((m) => UCI_MOVE.test(m))) {
    const start = history.start.trim().split(/\s+/).join(' ');
    if (start === 'startpos' || start === START_POSITION) return `position startpos moves ${history.moves.join(' ')}`;
    if (start && start.split(' ').length >= 4) return `position fen ${start} moves ${history.moves.join(' ')}`;
  }
  return `position fen ${fen}`;
}
