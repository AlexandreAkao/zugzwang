import type { StoredGame } from '../../lib/games';
import { OPENINGS } from '../openings/data/index.ts';
import { ecoMatches } from '../openings/model/format.ts';
import { getLines } from '../openings/model/lines.ts';
import type { Opening } from '../openings/model/types.ts';
import { entryFor } from './chances';
import { UNKNOWN_OPENING_KEY } from './insights';
import { openingFamilyKey, openingFromMoves } from './openings';
import { parseHeaders } from './pgn';
import type { Color, MistakeRecord, Motif, ReviewIndexEntry } from './types';

/**
 * Links from "Onde estou errando" to the trainers: the opening course that
 * matches the games of an opening family, and the tactics theme that drills a
 * recurring mistake pattern.
 */

// ---------------------------------------------------------------- opening courses

/** Lowercase, accent- and punctuation-free words, space separated. */
function words(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Does `text` contain `phrase` as whole words (both already passed through `words`)? */
function containsPhrase(text: string, phrase: string): boolean {
  return phrase.length > 0 && ` ${text} `.includes(` ${phrase} `);
}

/** Family key of the course itself, from its English name ("Sicilian Defense (Najdorf)" → "Sicilian Defense"). */
function courseFamily(course: Opening): string | null {
  return openingFamilyKey(course.name.en);
}

const coverageCache = new WeakMap<Opening, Map<string, number>>();

/**
 * Opening families the course's lines reach, with how many lines reach each
 * (the Italian course also covers the Two Knights, the Philidor and the Petrov;
 * the 1...e5 course covers the Italian, the Ruy Lopez, the Scotch…).
 */
export function courseCoverage(course: Opening): Map<string, number> {
  const cached = coverageCache.get(course);
  if (cached) return cached;
  const families = new Map<string, number>();
  for (const line of getLines(course)) {
    const family = openingFamilyKey(openingFromMoves(line.sans, 'en'));
    if (family) families.set(family, (families.get(family) ?? 0) + 1);
  }
  coverageCache.set(course, families);
  return families;
}

function ecoValue(code: string): number | null {
  const m = /^([A-E])(\d\d)$/.exec(code.trim().toUpperCase());
  return m ? (m[1].charCodeAt(0) - 65) * 100 + Number(m[2]) : null;
}

/** Number of ECO codes in a course's ECO field ("B10–B19" → 10, "D02 / A46 / A48" → 3). */
function ecoSpan(eco: string): number {
  return eco.split('/').reduce((sum, part) => {
    const [from, to = from] = part.split(/[–-]/).map((s) => ecoValue(s));
    return from !== null && to !== null && to >= from ? sum + (to - from + 1) : sum;
  }, 0);
}

/** A valid ECO code ("B90") or null. */
export function normalizeEco(eco: string | null | undefined): string | null {
  const code = eco?.trim().toUpperCase();
  return code && ecoValue(code) !== null ? code : null;
}

/** ECO code from a PGN's `ECO` tag (Lichess and Chess.com exports carry one). */
export function ecoOfPgn(pgn: string): string | null {
  return normalizeEco(parseHeaders(pgn).ECO);
}

export interface CourseQuery {
  /** Opening name of the game ("Sicilian Defense: Najdorf Variation", "Defesa Siciliana"). */
  opening: string | null | undefined;
  /** ECO code of the game, if known. */
  eco?: string | null;
  /** Side the user played; only courses for that side match. Null: any side. */
  color: Color | null;
}

/**
 * Course that trains the opening of a game, or null when there is none.
 * Only courses where the user plays the same side are considered; then, in order:
 *
 * 1. the course about that opening family ("Caro-Kann Defense" → caro-kann);
 * 2. a course whose opening is named in the game's opening ("Queen's Pawn Game: London System" → londres);
 * 3. a course whose lines reach that family, most lines first (Italian Game as Black → jogo-aberto);
 * 4. a course whose lines reach an opening named in the game's opening;
 * 5. a course whose ECO range holds the game's ECO code, narrowest range first.
 */
export function courseForGame(query: CourseQuery, courses: readonly Opening[] = OPENINGS): Opening | null {
  const pool = query.color ? courses.filter((c) => c.side === query.color) : [...courses];
  if (pool.length === 0) return null;
  const family = openingFamilyKey(query.opening);
  if (family && query.opening) {
    const own = pool.find((c) => courseFamily(c) === family);
    if (own) return own;

    const text = words(query.opening);
    const named = pool.find((c) => {
      const f = courseFamily(c);
      return f !== null && containsPhrase(text, words(f));
    });
    if (named) return named;

    const byLines = mostLines(pool, (covered) => (covered === family ? 1 : 0));
    if (byLines) return byLines;

    const byNamedLines = mostLines(pool, (covered) => (containsPhrase(text, words(covered)) ? 1 : 0));
    if (byNamedLines) return byNamedLines;
  }
  const eco = normalizeEco(query.eco);
  if (eco) {
    const byEco = pool.filter((c) => ecoMatches(c.eco, eco)).sort((a, b) => ecoSpan(a.eco) - ecoSpan(b.eco));
    if (byEco.length > 0) return byEco[0];
  }
  return null;
}

/** Course with the most lines in the families accepted by `accept` (first course wins ties); null when none. */
function mostLines(pool: readonly Opening[], accept: (family: string) => number): Opening | null {
  let best: Opening | null = null;
  let bestLines = 0;
  for (const course of pool) {
    let n = 0;
    for (const [covered, lines] of courseCoverage(course)) n += accept(covered) * lines;
    if (n > bestLines) {
      best = course;
      bestLines = n;
    }
  }
  return best;
}

/**
 * Course for each opening family of the insights breakdown (`OpeningStat.key`):
 * the course matched by most of the user's reviewed games of that family.
 * Families without a matching course are left out.
 */
export function coursesByOpening(
  games: readonly StoredGame[],
  index: Record<string, ReviewIndexEntry>,
  courses: readonly Opening[] = OPENINGS,
): Map<string, Opening> {
  const tally = new Map<string, Map<Opening, number>>();
  for (const game of games) {
    if (!entryFor(index, game) || !game.playerColor) continue;
    const course = courseForGame({ opening: game.opening, eco: ecoOfPgn(game.pgn), color: game.playerColor }, courses);
    if (!course) continue;
    const key = openingFamilyKey(game.opening) ?? UNKNOWN_OPENING_KEY;
    let counts = tally.get(key);
    if (!counts) {
      counts = new Map();
      tally.set(key, counts);
    }
    counts.set(course, (counts.get(course) ?? 0) + 1);
  }
  const result = new Map<string, Opening>();
  for (const [key, counts] of tally) {
    let best: Opening | null = null;
    let bestN = 0;
    for (const [course, n] of counts) {
      if (n > bestN) {
        best = course;
        bestN = n;
      }
    }
    if (best) result.set(key, best);
  }
  return result;
}

// ---------------------------------------------------------------- tactics themes

/** Mate puzzle theme for a mate in `n` (1, 2, or 3+; unknown → mate in 2). */
export function mateTheme(n: number | null | undefined): string {
  const moves = n === null || n === undefined || !Number.isFinite(n) ? 0 : Math.abs(Math.round(n));
  if (moves === 1) return 'mateIn1';
  if (moves >= 3) return 'mateIn3';
  return 'mateIn2';
}

/**
 * Tactics theme (a key of `FILTER_THEMES`) that drills a recurring mistake
 * pattern, or null when no puzzle theme fits:
 *
 * - hanging_piece → hangingPiece;
 * - missed_mate / allowed_mate → mateIn1, mateIn2 or mateIn3 (from `mateIn`);
 * - missed_tactic → fork, the most common way to win material;
 * - material_loss, bad_trade, lost_advantage → null (no specific theme).
 */
export function themeForMotif(motif: Motif, mateIn?: number | null): string | null {
  switch (motif) {
    case 'hanging_piece':
      return 'hangingPiece';
    case 'missed_mate':
    case 'allowed_mate':
      return mateTheme(mateIn);
    case 'missed_tactic':
      return 'fork';
    default:
      return null;
  }
}

/**
 * Theme for one reviewed move (a stored mistake or a `MoveReview`): the most
 * specific pattern wins (missed mate, allowed mate, hanging piece, missed tactic).
 */
export function themeForMistake(m: Pick<MistakeRecord, 'motifs' | 'missedMate' | 'allowedMate'>): string | null {
  const motifs: readonly Motif[] = Array.isArray(m.motifs) ? m.motifs : [];
  if (motifs.includes('missed_mate') || (m.missedMate !== null && m.missedMate > 0)) return themeForMotif('missed_mate', m.missedMate);
  if (motifs.includes('allowed_mate') || m.allowedMate !== null) return themeForMotif('allowed_mate', m.allowedMate);
  for (const motif of ['hanging_piece', 'missed_tactic'] as const) {
    if (motifs.includes(motif)) return themeForMotif(motif);
  }
  return null;
}
