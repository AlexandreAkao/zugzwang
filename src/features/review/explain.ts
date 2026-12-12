import { Chess, type Square } from 'chess.js';
import type { Color, MoveClass, Motif, PieceKind } from './types';

/**
 * pt-BR explanation heuristics for a reviewed move. They combine the engine
 * evaluations with a short replay of the engine's lines:
 *
 * - **Permitiu mate / Não viu mate**: from the mate scores.
 * - **Deixou peça pendurada**: the opponent's best reply captures a piece
 *   (not a pawn) that was undefended or defended only by more valuable pieces,
 *   and the reply line nets ≥ 2 pawns of material.
 * - **Perdeu material**: the reply line nets ≥ 2 pawns of material otherwise.
 * - **Troca ruim**: the played move was a capture whose exchange sequence loses
 *   ≥ 1 pawn of material.
 * - **Não viu a tática**: the engine's best line from the position before the
 *   move wins ≥ 2 pawns of material that the played move did not.
 * - **Perdeu a vantagem**: win% went from clearly better (≥ 65%) to roughly equal
 *   or worse (< 55%), or from equal-ish to losing.
 */

export const PIECE_VALUE: Record<PieceKind, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

export const PIECE_NAME: Record<PieceKind, string> = {
  p: 'peão',
  n: 'cavalo',
  b: 'bispo',
  r: 'torre',
  q: 'dama',
  k: 'rei',
};

/** Article for each piece name ("o cavalo", "a dama"). */
const PIECE_ARTICLE: Record<PieceKind, string> = { p: 'o', n: 'o', b: 'o', r: 'a', q: 'a', k: 'o' };

export function pieceWithArticle(p: PieceKind): string {
  return `${PIECE_ARTICLE[p]} ${PIECE_NAME[p]}`;
}

/** Material balance (pawn units) from `color`'s point of view. */
export function materialBalance(fen: string, color: Color): number {
  const board = fen.split(' ')[0];
  let white = 0;
  let black = 0;
  for (const ch of board) {
    const lower = ch.toLowerCase() as PieceKind;
    if (!(lower in PIECE_VALUE)) continue;
    if (ch === lower) black += PIECE_VALUE[lower];
    else white += PIECE_VALUE[lower];
  }
  return color === 'white' ? white - black : black - white;
}

interface Replayed {
  fens: string[];
  sans: string[];
  firstCapture?: { piece: PieceKind; square: string; by: PieceKind };
}

function toColorCode(c: Color): 'w' | 'b' {
  return c === 'white' ? 'w' : 'b';
}

/** Replay up to `max` UCI moves from `fen`; stops at the first illegal move. */
export function replayUci(fen: string, uci: string[], max = 6): Replayed {
  const out: Replayed = { fens: [fen], sans: [] };
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return out;
  }
  for (const m of uci.slice(0, max)) {
    try {
      const mv = chess.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m.length > 4 ? m[4] : undefined });
      if (out.sans.length === 0 && mv.captured) {
        out.firstCapture = { piece: mv.captured as PieceKind, square: mv.to, by: mv.piece as PieceKind };
      }
      out.sans.push(mv.san);
      out.fens.push(mv.after);
    } catch {
      break;
    }
  }
  return out;
}

/**
 * Material change for `color` along a replayed line, read after the last
 * complete exchange: only positions at even indexes (after both sides moved)
 * within the first `plies` plies count, so a trailing capture whose recapture
 * is not in the line is ignored. Falls back to the last position.
 */
function settledMaterialDelta(line: Replayed, color: Color, plies: number): number {
  const base = materialBalance(line.fens[0], color);
  const fens = line.fens.slice(0, plies + 1);
  const settled = fens.filter((_, i) => i % 2 === 0 && i > 0);
  const last = settled.length > 0 ? settled[settled.length - 1] : fens[fens.length - 1];
  return materialBalance(last, color) - base;
}

/** Is the piece on `square` (belonging to `owner`) defended by `owner` in `fen`? */
function isDefended(fen: string, square: string, owner: Color): { defended: boolean; cheapestDefender: number } {
  try {
    const chess = new Chess(fen);
    const defenders = chess.attackers(square as Square, toColorCode(owner));
    let cheapest = Infinity;
    for (const sq of defenders) {
      const p = chess.get(sq);
      if (p) cheapest = Math.min(cheapest, PIECE_VALUE[p.type as PieceKind] || 100);
    }
    return { defended: defenders.length > 0, cheapestDefender: cheapest };
  } catch {
    return { defended: true, cheapestDefender: 0 };
  }
}

export interface ExplainInput {
  mover: Color;
  classification: MoveClass;
  fenBefore: string;
  fenAfter: string;
  san: string;
  /** Destination square of the played move. */
  to: string;
  captured?: PieceKind;
  winBefore: number;
  winAfter: number;
  missedMate: number | null;
  allowedMate: number | null;
  bestSan: string | null;
  /** Engine's best line from the position before the move (UCI). */
  bestPv: string[];
  /** Engine's best line from the position after the move (UCI, opponent to move). */
  replyPv: string[];
  /** Whether the played move was the engine's best. */
  isBest: boolean;
}

export interface Explanation {
  motifs: Motif[];
  text: string[];
}

export function explainMove(input: ExplainInput): Explanation {
  const motifs: Motif[] = [];
  const text: string[] = [];
  const isError = input.classification === 'inaccuracy' || input.classification === 'mistake' || input.classification === 'blunder';
  if (!isError && input.missedMate === null && input.allowedMate === null) return { motifs, text };

  if (input.allowedMate !== null) {
    motifs.push('allowed_mate');
    text.push(
      input.allowedMate <= 1
        ? 'Permitiu mate em 1 lance.'
        : `Permitiu um mate forçado em ${input.allowedMate} lances.`,
    );
  }
  if (input.missedMate !== null && input.missedMate > 0) {
    motifs.push('missed_mate');
    text.push(
      input.missedMate === 1
        ? `Não viu o mate em 1${input.bestSan ? ` (${input.bestSan})` : ''}.`
        : `Não viu o mate em ${input.missedMate}${input.bestSan ? ` começando com ${input.bestSan}` : ''}.`,
    );
  }

  // Material consequences of the played move, from the engine's reply line.
  if (input.allowedMate === null) {
    const reply = replayUci(input.fenAfter, input.replyPv, 6);
    const moveDelta = materialBalance(input.fenAfter, input.mover) - materialBalance(input.fenBefore, input.mover);
    const replyDelta = settledMaterialDelta(reply, input.mover, 4);
    const net = moveDelta + replyDelta; // material change vs. the position before the move
    const first = reply.firstCapture;
    const recapture = !!input.captured && first?.square === input.to;

    if (first && !recapture && first.piece !== 'p' && replyDelta <= -2 && net <= -2) {
      const def = isDefended(input.fenAfter, first.square, input.mover);
      if (!def.defended || PIECE_VALUE[first.by] < PIECE_VALUE[first.piece]) {
        motifs.push('hanging_piece');
        text.push(`Deixou ${pieceWithArticle(first.piece)} pendurad${PIECE_ARTICLE[first.piece]} em ${first.square}.`);
      }
    }
    if (!motifs.includes('hanging_piece')) {
      if (input.captured && net <= -1) {
        motifs.push('bad_trade');
        text.push(`Troca ruim: ${input.san} acaba perdendo material (${formatPawns(-net)}).`);
      } else if (net <= -2) {
        motifs.push('material_loss');
        text.push(`Perdeu material (${formatPawns(-net)}) após a melhor resposta do adversário.`);
      }
    }
  }

  // Missed tactic: the best line wins material the played move does not.
  if (!input.isBest && input.missedMate === null && input.bestPv.length > 0) {
    const best = replayUci(input.fenBefore, input.bestPv, 6);
    const gain = settledMaterialDelta(best, input.mover, 5);
    const reply = replayUci(input.fenAfter, input.replyPv, 5);
    const playedNet =
      materialBalance(input.fenAfter, input.mover) -
      materialBalance(input.fenBefore, input.mover) +
      settledMaterialDelta(reply, input.mover, 4);
    if (gain >= 2 && gain - playedNet >= 2) {
      motifs.push('missed_tactic');
      text.push(`Não viu a tática: ${input.bestSan ?? 'o melhor lance'} ganhava material (${formatPawns(gain)}).`);
    }
  }

  // Advantage swings.
  if (input.winBefore >= 65 && input.winAfter < 55) {
    motifs.push('lost_advantage');
    text.push(
      input.winAfter < 35 ? 'Jogou fora uma posição melhor e ficou pior.' : 'Perdeu a vantagem que tinha.',
    );
  } else if (input.winBefore >= 40 && input.winAfter < 25 && !motifs.includes('allowed_mate')) {
    text.push('A posição equilibrada ficou perdida.');
  }

  if (input.bestSan && !input.isBest) {
    text.push(`O melhor era ${input.bestSan}.`);
  }
  return { motifs: Array.from(new Set(motifs)), text };
}

function formatPawns(n: number): string {
  const v = Math.round(n);
  return v === 1 ? '1 peão de material' : `${v} peões de material`;
}
