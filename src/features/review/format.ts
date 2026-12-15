import { formatDate as formatLocaleDate, formatNumber, msg, type Locale } from '../../i18n/index.ts';
import { displaySan, formatSanLine } from '../../lib/chess.ts';
import { displayPlayerName } from '../../lib/games.ts';
import { sameMove } from './classify.ts';
import { LABELS } from './labels.ts';
import { ERRORS } from './messages.ts';
import type { Color, MoveClass, MoveReview } from './types.ts';

/** "05/03/2024" (pt-BR) / "03/05/2024" (en), or '' when unknown/invalid. Accepts ISO and PGN ("2024.03.05") dates. */
export function formatDate(iso: string | null | undefined, locale?: Locale): string {
  if (!iso) return '';
  const normalised = iso.replace(/^(\d{4})\.(\d{2})\.(\d{2})/, '$1-$2-$3');
  // A bare date is a calendar day: read it as local midnight, not UTC (which would show the day before west of UTC).
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(normalised);
  const t = day ? new Date(Number(day[1]), Number(day[2]) - 1, Number(day[3])).getTime() : Date.parse(normalised);
  if (Number.isNaN(t)) return '';
  return formatLocaleDate(t, { day: '2-digit', month: '2-digit', year: 'numeric' }, locale);
}

/** Number with a fixed number of decimals in the locale ("85,3" / "85.3"). */
export function fixed(v: number, digits = 1, locale?: Locale): string {
  return formatNumber(v, { minimumFractionDigits: digits, maximumFractionDigits: digits }, locale);
}

export type Outcome = 'win' | 'draw' | 'loss' | 'unknown';

export function outcomeFor(result: string, color: Color | null): Outcome {
  if (result === '1/2-1/2') return 'draw';
  if (!color || (result !== '1-0' && result !== '0-1')) return 'unknown';
  return (result === '1-0') === (color === 'white') ? 'win' : 'loss';
}

export function outcomeLabel(o: Outcome, locale?: Locale): string {
  return msg(LABELS, locale).outcome[o];
}

export function colorLabel(c: Color, locale?: Locale): string {
  return msg(LABELS, locale).color[c];
}

/**
 * Display form of a stored player name in `locale`: the app's own labels ("Você",
 * "Stockfish nível N", and the import placeholders "Brancas"/"Pretas"/"Anônimo")
 * follow the locale whichever language they were saved in; real names pass through.
 */
export function playerName(name: string, locale?: Locale): string {
  for (const k of ['defaultWhite', 'defaultBlack', 'anonymous'] as const) {
    if (name === ERRORS['pt-BR'][k] || name === ERRORS.en[k]) return msg(ERRORS, locale)[k];
  }
  return displayPlayerName(name, locale);
}

export function percent(v: number | null | undefined, digits = 1, locale?: Locale): string {
  return v === null || v === undefined ? '—' : `${fixed(v, digits, locale)}%`;
}

/** "1 erro" / "3 erros". */
export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

const SAN_TOKEN = /\b([KQRBN][a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?[+#]?|[a-h](?:x[a-h])?[1-8]=[QRBN][+#]?)/g;

/** Figurine notation for display, also inside free text ("The best move was Nf3." → "The best move was ♘f3."). */
export function fig(text: string): string {
  return text.replace(SAN_TOKEN, (m) => displaySan(m));
}

/** Numbered SAN line in figurine notation. */
export function figLine(fen: string, sans: string[]): string {
  return formatSanLine(fen, sans.map((s) => displaySan(s)));
}

/** Adds a period unless the sentence already ends in . ! or ? ("Nf3 é brilhante!!" keeps its own). */
export function asSentence(text: string): string {
  return /[.!?]$/.test(text) ? text : `${text}.`;
}

const SCORES: Record<string, string> = { '1-0': '1-0', '0-1': '0-1', '1/2-1/2': '½-½' };

/** "Alice 1-0 Bob", "Alice ½-½ Bob"; "Ana × Bia" while the result is unknown ('*'). */
export function gameTitle(white: string, black: string, result: string): string {
  const score = SCORES[result];
  return score ? `${white} ${score} ${black}` : `${white} × ${black}`;
}

/** "3." for White's move, "3..." for Black's. */
export function moveNumberLabel(move: { moveNumber: number; color: Color }): string {
  return `${move.moveNumber}${move.color === 'white' ? '.' : '...'}`;
}

/** "3. Nf3" or "3... Nf6"; the caller gives the SAN as it should read (figurines or plain). */
export function moveLabel(move: { moveNumber: number; color: Color }, san: string): string {
  return `${moveNumberLabel(move)} ${san}`;
}

/** Classes whose move needs no "best line" (the move was as good as it gets). */
const TOP_CLASSES: MoveClass[] = ['brilliant', 'great', 'best', 'forced'];

/** Was the played move the engine's own choice? Then there is no better move to show. */
export function playedBest(m: MoveReview): boolean {
  return TOP_CLASSES.includes(m.classification) || (!!m.bestMove && sameMove(m.uci, m.bestMove));
}
