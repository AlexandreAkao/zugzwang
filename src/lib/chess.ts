import { Chess, validateFen } from 'chess.js';
import type { BoardMove } from '../components/Board.tsx';

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/** "e7e8q" -> { from: 'e7', to: 'e8', promotion: 'q' } */
export function uciToMove(uci: string): BoardMove {
  const promotion = uci[4] as BoardMove['promotion'] | undefined;
  return promotion ? { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion } : { from: uci.slice(0, 2), to: uci.slice(2, 4) };
}

export function isValidFen(fen: string): boolean {
  return validateFen(fen.trim()).ok;
}

/** Converts a UCI principal variation into SAN moves (stops at the first illegal move). */
export function pvToSan(fen: string, pv: string[], maxMoves = pv.length): string[] {
  const out: string[] = [];
  try {
    const chess = new Chess(fen);
    for (const uci of pv.slice(0, maxMoves)) out.push(chess.move(uciToMove(uci)).san);
  } catch {
    /* stop at first illegal/garbled move */
  }
  return out;
}

/** Formats SAN moves with move numbers starting from `fen`: "12. e4 e5 13. Nf3" / "12... e5 13. Nf3". */
export function formatSanLine(fen: string, sans: string[]): string {
  const parts = fen.trim().split(/\s+/);
  let moveNo = Number(parts[5]) || 1;
  let white = parts[1] !== 'b';
  const out: string[] = [];
  sans.forEach((san, i) => {
    if (white) out.push(`${moveNo}. ${san}`);
    else out.push(i === 0 ? `${moveNo}... ${san}` : san);
    if (!white) moveNo++;
    white = !white;
  });
  return out.join(' ');
}

/** Short pt-BR description of a finished game, or null if the game is not over. */
export function gameOverReason(chess: Chess): string | null {
  if (chess.isCheckmate()) return 'Xeque-mate';
  if (chess.isStalemate()) return 'Afogamento';
  if (chess.isInsufficientMaterial()) return 'Material insuficiente';
  if (chess.isThreefoldRepetition()) return 'Repetição tripla';
  if (chess.isDrawByFiftyMoves()) return 'Regra dos 50 lances';
  if (chess.isDraw()) return 'Empate';
  return null;
}
