import { tx, type Locale, type LocalizedText } from '../../../i18n/index.ts';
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

/**
 * Picks the current language of a course text (comments, names, ideas) and
 * converts the SAN moves embedded in it to figurines.
 */
export function dText(text: LocalizedText | string, locale?: Locale): string {
  return tx(text, locale).replace(SAN_IN_TEXT, (_, before: string, san: string) => `${before}${fig(san)}`);
}
