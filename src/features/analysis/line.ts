import { Chess } from 'chess.js';
import type { BoardMove } from '../../components/Board.tsx';
import { START_FEN, isValidFen, uciToMove } from '../../lib/chess.ts';

export interface Ply {
  san: string;
  uci: string;
  from: string;
  to: string;
  /** Position after this move. */
  fen: string;
}

/** A linear move sequence with a cursor (`index` = number of plies applied). */
export interface MoveLine {
  startFen: string;
  plies: Ply[];
  index: number;
  /** PGN tags of a loaded game (White, Black, Date…), kept for "Revisar partida completa". */
  headers?: Record<string, string>;
}

export function newLine(startFen: string = START_FEN): MoveLine {
  return { startFen, plies: [], index: 0 };
}

export function currentFen(line: MoveLine): string {
  return line.index === 0 ? line.startFen : line.plies[line.index - 1].fen;
}

/** Plays a move (BoardMove, UCI or SAN) at the cursor. Continuing the existing line keeps the future; otherwise it is replaced. */
export function playMove(line: MoveLine, move: BoardMove | string): MoveLine | null {
  const chess = new Chess(currentFen(line));
  let m;
  try {
    m = chess.move(typeof move === 'string' && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move) ? uciToMove(move) : move);
  } catch {
    return null;
  }
  const uci = `${m.from}${m.to}${m.promotion ?? ''}`;
  if (line.plies[line.index]?.uci === uci) return { ...line, index: line.index + 1 };
  const ply: Ply = { san: m.san, uci, from: m.from, to: m.to, fen: m.after };
  return { ...line, plies: [...line.plies.slice(0, line.index), ply], index: line.index + 1 };
}

export function goTo(line: MoveLine, index: number): MoveLine {
  return { ...line, index: Math.max(0, Math.min(line.plies.length, index)) };
}

/** Parses a FEN or a PGN (movetext alone is fine). Cursor ends at the last move. */
export function parseInput(text: string): MoveLine | null {
  const input = text.trim();
  if (!input) return null;
  if (isValidFen(input)) return newLine(input);
  const chess = new Chess();
  try {
    chess.loadPgn(input);
  } catch {
    return null;
  }
  const history = chess.history({ verbose: true });
  if (history.length === 0 && !/\[FEN\s/i.test(input)) return null;
  const plies: Ply[] = history.map((m) => ({
    san: m.san,
    uci: `${m.from}${m.to}${m.promotion ?? ''}`,
    from: m.from,
    to: m.to,
    fen: m.after,
  }));
  const startFen = history[0]?.before ?? chess.fen();
  const headers = Object.fromEntries(
    Object.entries(chess.getHeaders()).filter(([k, v]) => v && v !== '?' && k !== 'SetUp' && k !== 'FEN'),
  );
  return Object.keys(headers).length > 0 ? { startFen, plies, index: plies.length, headers } : { startFen, plies, index: plies.length };
}

/** PGN of the whole line (all plies, regardless of the cursor). */
export function linePgn(line: MoveLine): string {
  const chess = new Chess(line.startFen);
  for (const p of line.plies) chess.move(uciToMove(p.uci));
  return chess.pgn();
}

/**
 * PGN of the whole line for a full game review: the loaded game's tags (if
 * any) and a result taken from the final position when the game is over.
 */
export function reviewPgn(line: MoveLine): string {
  const chess = new Chess(line.startFen);
  for (const p of line.plies) chess.move(uciToMove(p.uci));
  for (const [k, v] of Object.entries(line.headers ?? {})) {
    if (k !== 'Result') chess.setHeader(k, v);
  }
  const result = chess.isCheckmate()
    ? chess.turn() === 'w'
      ? '0-1'
      : '1-0'
    : chess.isDraw()
      ? '1/2-1/2'
      : (line.headers?.Result ?? '*');
  chess.setHeader('Result', result);
  return chess.pgn();
}
