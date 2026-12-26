import type { StoredGame } from '../../lib/games.ts';
import {
  SERIOUS_CLASSES,
  type ByColor,
  type ChanceKind,
  type ChanceRecord,
  type Color,
  type MoveClass,
  type MoveReview,
  type Motif,
  type ReviewIndexEntry,
} from './types.ts';

/**
 * A chance is a serious mistake (Mistake, Miss or Blunder) by one player that left the other
 * with at least `MIN_WIN`, objective winning chances, and a reply that was a choice. It was
 * taken when the reply was not a serious mistake: the same classes the review shows, so the
 * score never contradicts the game's page.
 */
const MIN_WIN = 60;

type ChanceMove = Pick<MoveReview, 'ply' | 'color' | 'classification' | 'winAfter' | 'motifs'>;

const isSerious = (c: MoveClass) => SERIOUS_CLASSES.includes(c);

function kindOf(motifs: readonly Motif[]): ChanceKind {
  if (motifs.includes('allowed_mate')) return 'mate';
  return motifs.some((m) => m === 'hanging_piece' || m === 'material_loss' || m === 'bad_trade') ? 'material' : 'other';
}

/** `reply` gives the class of a ply; undefined when the game had already ended. */
function collect(moves: readonly ChanceMove[], reply: (ply: number) => MoveClass | undefined): ByColor<ChanceRecord[]> {
  const out: ByColor<ChanceRecord[]> = { white: [], black: [] };
  for (const m of moves) {
    if (!isSerious(m.classification) || 100 - m.winAfter < MIN_WIN) continue;
    const answer = reply(m.ply + 1);
    if (!answer || answer === 'forced') continue;
    out[m.color === 'white' ? 'black' : 'white'].push({ ply: m.ply, kind: kindOf(m.motifs), taken: !isSerious(answer) });
  }
  return out;
}

/** The chances each color got, from a full review. */
export function chancesOfReview(moves: readonly MoveReview[]): ByColor<ChanceRecord[]> {
  return collect(moves, (ply) => moves[ply - 1]?.classification);
}

/**
 * The same from an index entry that still holds both colors' mistakes. Only errors are stored,
 * so any other reply reads as taken, including a forced one.
 */
export function chancesOfEntry(entry: ReviewIndexEntry): ByColor<ChanceRecord[]> {
  const classes = new Map(entry.mistakes.map((m) => [m.ply, m.classification]));
  return collect(entry.mistakes, (ply) => (ply > entry.plies ? undefined : (classes.get(ply) ?? 'good')));
}

/** Whether the entry can be read at all: one damaged record must not stop the others. */
export function isReadable(entry: ReviewIndexEntry | null | undefined): entry is ReviewIndexEntry {
  return Array.isArray(entry?.mistakes) && entry.mistakes.every((m) => Array.isArray(m?.motifs));
}

/**
 * The game's index entry, for every screen that reads the index. Undefined when the game counts
 * as not reviewed: without an entry, with a damaged one, or with one that only holds the other
 * color's mistakes (the color was changed and there was no analysis to build it from).
 */
export function entryFor(
  index: Record<string, ReviewIndexEntry>,
  game: Pick<StoredGame, 'id' | 'playerColor'>,
): ReviewIndexEntry | undefined {
  const entry = index[game.id];
  if (!isReadable(entry)) return undefined;
  return entry.mistakesOf && game.playerColor && entry.mistakesOf !== game.playerColor ? undefined : entry;
}

/** The chances `color` got, whether or not the entry was saved with them. */
export function chancesFor(entry: ReviewIndexEntry, color: Color): ChanceRecord[] {
  return (entry.chances ?? chancesOfEntry(entry))[color];
}

/**
 * The entry with only `color`'s mistakes, and the chances of both. Unchanged without a color.
 * Null when it only has the other color's, so the review must be built again.
 */
export function keepMistakesOf(entry: ReviewIndexEntry, color: Color | null): ReviewIndexEntry | null {
  if (!color || entry.mistakesOf === color) return entry;
  if (entry.mistakesOf) return null;
  return {
    ...entry,
    chances: entry.chances ?? chancesOfEntry(entry),
    mistakes: entry.mistakes.filter((m) => m.color === color),
    mistakesOf: color,
  };
}
