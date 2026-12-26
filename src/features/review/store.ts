import { getGame, listGames, updateGame, type StoredGame } from '../../lib/games';
import { loadJSON, removeKey, saveJSON } from '../../lib/storage';
import { buildGameReview, CLASSIFIER_VERSION, CLASSIFIER_VERSION_NO_BOOK, hashPgn, toIndexEntry } from './analyze';
import { getLoadedBook, loadBook } from './book';
import { entryFor, isReadable, keepMistakesOf } from './chances';
import { KEYS } from './keys';
import { keepGames } from './leftovers';
import { DEFAULT_SETTINGS, type Color, type GameReview, type PositionEval, type ReviewIndexEntry, type ReviewSettings, type StoredAnalysis } from './types';

export { KEYS } from './keys';

export interface ReviewProfile {
  /** Usernames/names that identify the user in PGN tags (for playerColor detection). */
  usernames: string[];
  lichess: string;
  chesscom: string;
}

const EMPTY_PROFILE: ReviewProfile = { usernames: [], lichess: '', chesscom: '' };

export function loadProfile(): ReviewProfile {
  const p = loadJSON<Partial<ReviewProfile>>(KEYS.profile, EMPTY_PROFILE);
  return {
    usernames: Array.isArray(p.usernames) ? p.usernames.filter((u) => typeof u === 'string') : [],
    lichess: typeof p.lichess === 'string' ? p.lichess : '',
    chesscom: typeof p.chesscom === 'string' ? p.chesscom : '',
  };
}

export function saveProfile(p: ReviewProfile): void {
  saveJSON(KEYS.profile, p);
}

/** Remember a username (deduped, case-insensitive) for color detection. */
export function rememberUsername(name: string): ReviewProfile {
  const p = loadProfile();
  const n = name.trim();
  if (n && !p.usernames.some((u) => u.toLowerCase() === n.toLowerCase())) {
    p.usernames = [...p.usernames, n];
    saveProfile(p);
  }
  return p;
}

export function loadSettings(): ReviewSettings {
  const s = loadJSON<Partial<ReviewSettings>>(KEYS.settings, DEFAULT_SETTINGS);
  return {
    depth: typeof s.depth === 'number' && s.depth >= 6 && s.depth <= 30 ? s.depth : DEFAULT_SETTINGS.depth,
    movetimeMs: typeof s.movetimeMs === 'number' && s.movetimeMs >= 50 ? s.movetimeMs : null,
    multiPv: typeof s.multiPv === 'number' && s.multiPv >= 1 && s.multiPv <= 5 ? s.multiPv : DEFAULT_SETTINGS.multiPv,
  };
}

export function saveSettings(s: ReviewSettings): void {
  saveJSON(KEYS.settings, s);
}

/** One unfinished batch per game. Never expose these positions to the index or drills. */
export interface ReviewDraft {
  version: 1;
  pgnHash: string;
  settings: ReviewSettings;
  positions: (PositionEval | null)[];
}

export function sameSettings(a: ReviewSettings, b: ReviewSettings): boolean {
  return a.depth === b.depth && a.multiPv === b.multiPv && a.movetimeMs === b.movetimeMs;
}

export function loadDraft(game: StoredGame, fens: string[]): ReviewDraft | null {
  const draft = loadJSON<ReviewDraft | null>(KEYS.draft(game.id), null);
  if (draft?.version !== 1 || draft.pgnHash !== hashPgn(game.pgn) || !draft.settings ||
      !Array.isArray(draft.positions) || draft.positions.length !== fens.length) return null;
  // Check the ply as well as the game hash. Completed blocks need not form a prefix.
  const valid = draft.positions.every((p, i) => p === null || (
    p.fen === fens[i] && Number.isFinite(p.depth) && Number.isFinite(p.score?.value) &&
    Array.isArray(p.lines) && (p.terminal || p.lines.length > 0) &&
    p.lines.every((l) => Array.isArray(l?.pv) && Number.isFinite(l.score?.value))
  ));
  return valid && draft.positions.some(Boolean) ? draft : null;
}

/** Does nothing when the game was deleted meanwhile (in another tab, say). */
export function saveDraft(gameId: string, draft: ReviewDraft): void {
  if (getGame(gameId)) saveJSON(KEYS.draft(gameId), draft);
}

export function loadIndex(): Record<string, ReviewIndexEntry> {
  const idx = loadJSON<Record<string, ReviewIndexEntry>>(KEYS.index, {});
  return idx && typeof idx === 'object' ? idx : {};
}

function saveIndex(idx: Record<string, ReviewIndexEntry>): void {
  saveJSON(KEYS.index, idx);
}

export function loadAnalysis(gameId: string): StoredAnalysis | null {
  const a = loadJSON<StoredAnalysis | null>(KEYS.analysis(gameId), null);
  if (!a || a.version !== 1 || !Array.isArray(a.positions)) return null;
  return a;
}

const reviewCache = new Map<string, GameReview>();

/**
 * Keep the last successful review on a failed replacement. For a new review,
 * try to save at least the index entry so insights and drills remain available.
 * Nothing is stored for a game deleted while it was being analyzed.
 */
export function saveReview(game: StoredGame, analysis: StoredAnalysis): { review: GameReview; stored: boolean } {
  const review = buildGameReview(game.id, game.pgn, analysis.positions, analysis.settings, analysis.analyzedAt);
  const saved = getGame(game.id);
  if (!saved) return { review, stored: false };
  const stored = saveJSON(KEYS.analysis(game.id), analysis);
  // Writing the replacement index could evict the very analysis we just protected.
  if (!stored && loadAnalysis(game.id)) return { review, stored };
  if (stored) removeKey(KEYS.draft(game.id));
  const idx = loadIndex();
  idx[game.id] = toIndexEntry(review, saved.playerColor);
  saveIndex(idx);
  reviewCache.set(cacheKey(game, analysis), review);
  // The index write can itself reclaim the raw analysis.
  return { review, stored: stored && loadAnalysis(game.id) !== null };
}

function cacheKey(game: StoredGame, a: StoredAnalysis): string {
  // The opening book changes the classes (Book moves), so it is part of the key.
  return `${game.id}:${a.analyzedAt}:${a.pgnHash}:${getLoadedBook() ? 'book' : ''}`;
}

/** Cached review for a game, or null when it was never analyzed or the PGN changed. */
export function loadReview(game: StoredGame): GameReview | null {
  const a = loadAnalysis(game.id);
  if (!a || a.pgnHash !== hashPgn(game.pgn)) return null;
  const key = cacheKey(game, a);
  let review = reviewCache.get(key);
  if (!review) {
    try {
      review = buildGameReview(game.id, game.pgn, a.positions, a.settings, a.analyzedAt);
    } catch {
      return null;
    }
    reviewCache.set(key, review);
  }
  // Keep the index in sync (e.g. after heuristics changed or index was lost), and
  // upgrade entries saved before i18n (pt-BR `explanation` strings) to reason codes
  // or before the chess.com-style classes (book, brilliant, great, miss, forced).
  syncIndexEntry(review);
  return review;
}

/** Rewrite a saved game's index entry from `review` when the stored one is missing, damaged, older or about the other color. */
export function syncIndexEntry(review: GameReview): void {
  const game = getGame(review.gameId);
  if (!game) return;
  const idx = loadIndex();
  const current = entryFor(idx, game);
  if (
    current &&
    current.analyzedAt === review.analyzedAt &&
    !hasLegacyExplanations(current) &&
    !isStaleEntry(current, review.withBook) &&
    keepMistakesOf(current, game.playerColor) === current
  ) return;
  idx[game.id] = toIndexEntry(review, game.playerColor);
  saveIndex(idx);
}

/** Entry built by an older classifier than the one available now (see `ReviewIndexEntry.classifier`). */
export function isStaleEntry(entry: ReviewIndexEntry, withBook: boolean = !!getLoadedBook()): boolean {
  return (entry.classifier ?? 0) < (withBook ? CLASSIFIER_VERSION : CLASSIFIER_VERSION_NO_BOOK);
}

/**
 * Rebuild every index entry that is damaged, about the other color or written by an older
 * classifier from its cached evaluations (no engine involved), after loading the opening
 * book. Returns how many entries changed. Idempotent, so running it twice (StrictMode) is harmless.
 */
export async function refreshStaleIndex(): Promise<number> {
  try {
    await loadBook();
  } catch {
    /* offline without the book chunk: classes without Book still upgrade */
  }
  const idx = loadIndex();
  let changed = 0;
  for (const game of listGames()) {
    if (!(game.id in idx)) continue;
    const entry = entryFor(idx, game);
    if (entry && !isStaleEntry(entry)) continue;
    if (loadReview(game)) changed++;
  }
  return changed;
}

/** Index entry written before explanations became locale-independent reason codes. */
export function hasLegacyExplanations(entry: ReviewIndexEntry): boolean {
  return Array.isArray(entry.mistakes) && entry.mistakes.some((m) => !Array.isArray(m.reasons));
}

export function deleteReview(gameId: string): void {
  deleteReviews([gameId]);
}

/** Drops the draft, analysis, index entry, drill states and cached review of every listed game; the index is written once. */
export function deleteReviews(gameIds: Iterable<string>): void {
  const doomed = new Set(gameIds);
  if (doomed.size === 0) return;
  for (const gameId of doomed) {
    removeKey(KEYS.draft(gameId));
    removeKey(KEYS.analysis(gameId));
    for (const k of reviewCache.keys()) if (k.startsWith(`${gameId}:`)) reviewCache.delete(k);
  }
  const keep = (gameId: string) => !doomed.has(gameId);
  const idx = keepGames(loadIndex(), keep);
  if (idx) saveIndex(idx);
  // Their drills also hold the day's slots for new ones.
  const drills = keepGames(loadJSON<Record<string, unknown> | null>(KEYS.drills, null) ?? {}, keep);
  if (drills) saveJSON(KEYS.drills, drills);
}

/** Sets which side the user played, and keeps that side's mistakes in the review index. */
export function setPlayerColor(gameId: string, color: Color | null): StoredGame | undefined {
  const game = updateGame(gameId, { playerColor: color });
  if (game) alignIndex([game]);
  return game;
}

/**
 * Cuts the index entries of games whose color was just set to that color's mistakes. An entry
 * that only has the other color's is built again from the raw analysis. Without one it stays,
 * unused (see `entryFor`), so that going back to the first color brings the review back.
 */
export function alignIndex(games: readonly StoredGame[]): void {
  const idx = loadIndex();
  const rebuild: StoredGame[] = [];
  let changed = false;
  for (const game of games) {
    const current = idx[game.id];
    if (!current) continue;
    const kept = isReadable(current) ? keepMistakesOf(current, game.playerColor) : null;
    if (!kept) rebuild.push(game);
    else if (kept !== current) {
      idx[game.id] = kept;
      changed = true;
    }
  }
  if (changed) saveIndex(idx);
  for (const game of rebuild) loadReview(game);
}
