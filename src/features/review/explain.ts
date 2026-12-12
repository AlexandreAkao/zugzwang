import { Chess, type Square } from 'chess.js';
import { msg, type Locale } from '../../i18n/index.ts';
import { EXPLAIN } from './messages';
import type { Color, MistakeRecord, MoveClass, Motif, PieceKind, Reason } from './types';

/**
 * Explanation heuristics for a reviewed move. They combine the engine
 * evaluations with a short replay of the engine's lines and produce
 * locale-independent reason codes (`Reason`), rendered by `renderReason`:
 *
 * - **allowed_mate / missed_mate**: from the mate scores.
 * - **hanging_piece**: the opponent's best reply captures a piece
 *   (not a pawn) that was undefended or defended only by more valuable pieces,
 *   and the reply line nets ≥ 2 pawns of material.
 * - **material_loss**: the reply line nets ≥ 2 pawns of material otherwise.
 * - **bad_trade**: the played move was a capture whose exchange sequence loses
 *   ≥ 1 pawn of material.
 * - **missed_tactic**: the engine's best line from the position before the
 *   move wins ≥ 2 pawns of material that the played move did not.
 * - **lost_advantage**: win% went from clearly better (≥ 65%) to roughly equal
 *   or worse (< 55%); **equal_to_lost**: from equal-ish to losing.
 * - **best_was**: the engine's choice, when the played move was not it.
 */

export const PIECE_VALUE: Record<PieceKind, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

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

/** Locale-independent result of the heuristics (what reviews store). */
export interface MoveReasons {
  motifs: Motif[];
  reasons: Reason[];
}

export interface Explanation {
  motifs: Motif[];
  /** Explanation sentences in the current locale. */
  text: string[];
}

/** `explainReasons` rendered in the current locale. */
export function explainMove(input: ExplainInput): Explanation {
  const { motifs, reasons } = explainReasons(input);
  return { motifs, text: renderReasons(reasons) };
}

export function explainReasons(input: ExplainInput): MoveReasons {
  const motifs: Motif[] = [];
  const reasons: Reason[] = [];
  const done = (): MoveReasons => ({ motifs: Array.from(new Set(motifs)), reasons });
  const isError = input.classification === 'inaccuracy' || input.classification === 'mistake' || input.classification === 'blunder';
  if (!isError && input.missedMate === null && input.allowedMate === null) return done();

  if (input.allowedMate !== null) {
    motifs.push('allowed_mate');
    reasons.push({ code: 'allowed_mate', n: input.allowedMate });
  }
  if (input.missedMate !== null && input.missedMate > 0) {
    motifs.push('missed_mate');
    reasons.push({ code: 'missed_mate', n: input.missedMate, san: input.bestSan });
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
        reasons.push({ code: 'hanging_piece', piece: first.piece, square: first.square });
      }
    }
    if (!motifs.includes('hanging_piece')) {
      if (input.captured && net <= -1) {
        motifs.push('bad_trade');
        reasons.push({ code: 'bad_trade', san: input.san, pawns: Math.round(-net) });
      } else if (net <= -2) {
        motifs.push('material_loss');
        reasons.push({ code: 'material_loss', pawns: Math.round(-net) });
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
      reasons.push({ code: 'missed_tactic', san: input.bestSan, pawns: Math.round(gain) });
    }
  }

  // Advantage swings.
  if (input.winBefore >= 65 && input.winAfter < 55) {
    motifs.push('lost_advantage');
    reasons.push({ code: 'lost_advantage', worse: input.winAfter < 35 });
  } else if (input.winBefore >= 40 && input.winAfter < 25 && !motifs.includes('allowed_mate')) {
    reasons.push({ code: 'equal_to_lost' });
  }

  if (input.bestSan && !input.isBest) {
    reasons.push({ code: 'best_was', san: input.bestSan });
  }
  return done();
}

/** One explanation sentence in `locale` (default: current locale). */
export function renderReason(r: Reason, locale?: Locale): string {
  const t = msg(EXPLAIN, locale);
  switch (r.code) {
    case 'allowed_mate':
      return t.allowedMate(r.n);
    case 'missed_mate':
      return t.missedMate(r.n, r.san);
    case 'hanging_piece':
      return t.hangingPiece(r.piece, r.square);
    case 'bad_trade':
      return t.badTrade(r.san, r.pawns);
    case 'material_loss':
      return t.materialLoss(r.pawns);
    case 'missed_tactic':
      return t.missedTactic(r.san, r.pawns);
    case 'lost_advantage':
      return t.lostAdvantage(r.worse);
    case 'equal_to_lost':
      return t.equalToLost;
    case 'best_was':
      return t.bestWas(r.san);
    case 'text':
      return r.text;
  }
}

export function renderReasons(reasons: readonly Reason[], locale?: Locale): string[] {
  return reasons.map((r) => renderReason(r, locale));
}

// ---------------------------------------------------------------- legacy (pre-i18n) explanations

const PT_PIECES: Record<string, PieceKind> = { peão: 'p', cavalo: 'n', bispo: 'b', torre: 'r', dama: 'q', rei: 'k' };
const PAWNS = String.raw`(-?\d+) pe(?:ão|ões) de material`;

/** pt-BR sentences produced by the old `explainMove`, mapped back to reason codes. */
const LEGACY: [RegExp, (m: RegExpExecArray) => Reason][] = [
  [/^Permitiu mate em 1 lance\.$/, () => ({ code: 'allowed_mate', n: 1 })],
  [/^Permitiu um mate forçado em (\d+) lances\.$/, (m) => ({ code: 'allowed_mate', n: Number(m[1]) })],
  [/^Não viu o mate em 1(?: \((.+)\))?\.$/, (m) => ({ code: 'missed_mate', n: 1, san: m[1] ?? null })],
  [/^Não viu o mate em (\d+)(?: começando com (.+))?\.$/, (m) => ({ code: 'missed_mate', n: Number(m[1]), san: m[2] ?? null })],
  [
    /^Deixou [oa] (peão|cavalo|bispo|torre|dama|rei) pendurad[oa] em ([a-h][1-8])\.$/,
    (m) => ({ code: 'hanging_piece', piece: PT_PIECES[m[1]], square: m[2] }),
  ],
  [
    new RegExp(String.raw`^Troca ruim: (.+) acaba perdendo material \(${PAWNS}\)\.$`),
    (m) => ({ code: 'bad_trade', san: m[1], pawns: Number(m[2]) }),
  ],
  [
    new RegExp(String.raw`^Perdeu material \(${PAWNS}\) após a melhor resposta do adversário\.$`),
    (m) => ({ code: 'material_loss', pawns: Number(m[1]) }),
  ],
  [
    new RegExp(String.raw`^Não viu a tática: (.+) ganhava material \(${PAWNS}\)\.$`),
    (m) => ({ code: 'missed_tactic', san: m[1] === 'o melhor lance' ? null : m[1], pawns: Number(m[2]) }),
  ],
  [/^Jogou fora uma posição melhor e ficou pior\.$/, () => ({ code: 'lost_advantage', worse: true })],
  [/^Perdeu a vantagem que tinha\.$/, () => ({ code: 'lost_advantage', worse: false })],
  [/^A posição equilibrada ficou perdida\.$/, () => ({ code: 'equal_to_lost' })],
  [/^O melhor era (.+)\.$/, (m) => ({ code: 'best_was', san: m[1] })],
];

/** Parse one legacy pt-BR explanation line; unknown lines are kept verbatim (`code: 'text'`). */
export function parseLegacyExplanation(line: string): Reason {
  for (const [re, make] of LEGACY) {
    const m = re.exec(line);
    if (m) return make(m);
  }
  return { code: 'text', text: line };
}

/**
 * Reasons of a stored mistake: the current `reasons` field, or the legacy
 * pt-BR `explanation` strings of reviews saved before i18n, parsed back.
 */
export function recordReasons(m: Pick<MistakeRecord, 'reasons' | 'explanation'>): Reason[] {
  if (Array.isArray(m.reasons)) return m.reasons;
  return Array.isArray(m.explanation) ? m.explanation.filter((t) => typeof t === 'string').map(parseLegacyExplanation) : [];
}
