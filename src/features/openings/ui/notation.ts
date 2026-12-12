import { displaySan } from '../../../lib/chess.ts';
import { formatMoves, moveLabel, type VariationNode } from '../model/lines.ts';
import type { Opening } from '../model/types.ts';

/**
 * Display helpers: everything shown to the user uses figurine notation (♘f3),
 * while data, storage and tests keep canonical English SAN.
 */
const fig = (san: string) => displaySan(san);

export function dSan(san: string): string {
  return fig(san);
}

export function dLabel(opening: Opening, ply: number, san: string): string {
  return moveLabel(opening, ply, san, fig);
}

export function dMoves(opening: Opening, sans: readonly string[], fromPly = 0): string {
  return formatMoves(opening, sans, fromPly, fig);
}

export function dVariationLabel(opening: Opening, node: VariationNode): string {
  return dLabel(opening, node.ply, node.san);
}

// A SAN piece move (Nf3, Qxd8+, Nbd7, R1e2) or a pawn promotion (fxg1=N+) inside free text.
const SAN_IN_TEXT = /(^|[\s.(…/,–-])((?:[KQRBN][a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?|[a-h](?:x[a-h])?[18]=[QRBN])[+#]?)(?![\w])/g;

/** Converts SAN moves embedded in pt-BR text (comments, names, ideas) to figurines. */
export function dText(text: string): string {
  return text.replace(SAN_IN_TEXT, (_, before: string, san: string) => `${before}${fig(san)}`);
}
