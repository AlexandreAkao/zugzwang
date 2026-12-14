import { appKeys } from '../../lib/backup';
import { getGame, type StoredGame } from '../../lib/games';
import { loadJSON, removeKey, saveJSON, STORAGE_PREFIX } from '../../lib/storage';
import { buildGameReview, CLASSIFIER_VERSION, CLASSIFIER_VERSION_NO_BOOK, hashPgn, toIndexEntry } from './analyze';
import { getLoadedBook, loadBook } from './book';
import { DEFAULT_SETTINGS, type GameReview, type PositionEval, type ReviewIndexEntry, type ReviewSettings, type StoredAnalysis } from './types';

/** Storage keys (auto-prefixed with 'zugzwang:' by the storage module). */
export const KEYS = {
  analysis: (gameId: string) => `review:analysis:${gameId}`,
  draft: (gameId: string) => `review:draft:${gameId}`,
  index: 'review:index',
  settings: 'review:settings',
  profile: 'review:profile',
  drills: 'review:drills',
} as const;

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

export function saveDraft(gameId: string, draft: ReviewDraft): void {
  saveJSON(KEYS.draft(gameId), draft);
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

/** The index can outlive raw analyses or be missing after a failed index write. */
function evictionCandidates(except: string): string[] {
  const prefix = STORAGE_PREFIX + KEYS.analysis('');
  const candidates: { id: string; analyzedAt: string }[] = [];
  for (const key of appKeys()) {
    if (!key.startsWith(prefix)) continue;
    const id = key.slice(prefix.length);
    if (id === except) continue;
    const analysis = loadAnalysis(id);
    if (analysis) candidates.push({ id, analyzedAt: analysis.analyzedAt });
  }
  return candidates.sort((a, b) => Date.parse(a.analyzedAt) - Date.parse(b.analyzedAt)).map(({ id }) => id);
}

/**
 * Persist an analysis and its index entry. Returns false when the raw analysis
 * could not be stored (quota) — the index entry is still saved so insights work.
 */
export function saveReview(game: StoredGame, analysis: StoredAnalysis): { review: GameReview; stored: boolean } {
  const review = buildGameReview(game.id, game.pgn, analysis.positions, analysis.settings, analysis.analyzedAt);
  let candidates: string[] | undefined;
  const stored = saveJSON(KEYS.analysis(game.id), analysis, undefined, () => {
    candidates ??= evictionCandidates(game.id);
    const oldest = candidates.shift();
    if (!oldest) return false;
    removeKey(KEYS.analysis(oldest));
    return true;
  });
  if (stored) removeKey(KEYS.draft(game.id));
  const idx = loadIndex();
  idx[game.id] = toIndexEntry(review);
  saveIndex(idx);
  reviewCache.set(cacheKey(game, analysis), review);
  return { review, stored };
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
  const idx = loadIndex();
  const current = idx[game.id];
  if (!current || current.analyzedAt !== a.analyzedAt || hasLegacyExplanations(current) || isStaleEntry(current, review.withBook)) {
    idx[game.id] = toIndexEntry(review);
    saveIndex(idx);
  }
  return review;
}

/** Rewrite a game's index entry from `review` when the stored one is missing or older. */
export function syncIndexEntry(review: GameReview): void {
  const idx = loadIndex();
  const current = idx[review.gameId];
  if (current && current.analyzedAt === review.analyzedAt && !isStaleEntry(current, review.withBook)) return;
  idx[review.gameId] = toIndexEntry(review);
  saveIndex(idx);
}

/** Entry built by an older classifier than the one available now (see `ReviewIndexEntry.classifier`). */
export function isStaleEntry(entry: ReviewIndexEntry, withBook: boolean = !!getLoadedBook()): boolean {
  return (entry.classifier ?? 0) < (withBook ? CLASSIFIER_VERSION : CLASSIFIER_VERSION_NO_BOOK);
}

/**
 * Rebuild every index entry written by an older classifier from its cached
 * evaluations (no engine involved), after loading the opening book. Returns how
 * many entries changed. Idempotent, so running it twice (StrictMode) is harmless.
 */
export async function refreshStaleIndex(): Promise<number> {
  try {
    await loadBook();
  } catch {
    /* offline without the book chunk: classes without Book still upgrade */
  }
  const idx = loadIndex();
  let changed = 0;
  for (const [gameId, entry] of Object.entries(idx)) {
    if (!isStaleEntry(entry)) continue;
    const game = getGame(gameId);
    if (game && loadReview(game)) changed++;
  }
  return changed;
}

/** Index entry written before explanations became locale-independent reason codes. */
export function hasLegacyExplanations(entry: ReviewIndexEntry): boolean {
  return Array.isArray(entry.mistakes) && entry.mistakes.some((m) => !Array.isArray(m.reasons));
}

export function deleteReview(gameId: string): void {
  removeKey(KEYS.draft(gameId));
  removeKey(KEYS.analysis(gameId));
  const idx = loadIndex();
  if (idx[gameId]) {
    delete idx[gameId];
    saveIndex(idx);
  }
  for (const k of reviewCache.keys()) if (k.startsWith(`${gameId}:`)) reviewCache.delete(k);
}

export function isReviewed(gameId: string, index: Record<string, ReviewIndexEntry> = loadIndex()): boolean {
  return !!index[gameId];
}
