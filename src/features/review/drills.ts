import type { ChessEngine } from '../../engine/types';
import type { StoredGame } from '../../lib/games';
import { loadJSON, saveJSON } from '../../lib/storage';
import { terminalOf } from './analyze';
import { chancesFor, entryFor } from './chances';
import { positionWinFor, sameMove, THRESHOLDS } from './classify';
import { KEYS } from './store';
import { SERIOUS_CLASSES, type ChanceKind, type Color, type MistakeRecord, type MoveClass, type Motif, type Phase, type ReviewIndexEntry } from './types';
import type { Score } from '../../engine/types';

/**
 * "Treinar meus erros": every Erro, Perdeu (miss) or Blunder (or missed/allowed
 * mate) the user made becomes a "find the best move" puzzle, scheduled with a
 * Leitner system. A move the objective curve judged a Mistake or Blunder that
 * gives up at least a pawn of material (`isDrillMove`) is a drill too, even when
 * the player's rating curve rated it lower.
 */

export interface Puzzle {
  id: string;
  gameId: string;
  ply: number;
  moveNumber: number;
  fen: string;
  color: Color;
  playedSan: string;
  playedUci: string;
  bestMove: string;
  bestSan: string | null;
  solutionSan: string[];
  goodMoves: string[];
  classification: MoveClass;
  winLoss: number;
  /** Loss on the mover's rating curve, shown next to the class (`winLoss` stays objective and drives the check). */
  ratedWinLoss: number;
  winBefore: number;
  evalBefore: Score;
  phase: Phase;
  motifs: Motif[];
  /** What the opponent's mistake right before had left, when this one let it go. */
  chance: ChanceKind | null;
  opponent: string;
  opening: string | null;
}

export interface DrillFilter {
  motif?: Motif;
  phase?: Phase;
  chance?: ChanceKind;
}

export function matchingDrills(puzzles: Puzzle[], { motif, phase, chance }: DrillFilter): Puzzle[] {
  return puzzles.filter(
    (p) => (!motif || p.motifs.includes(motif)) && (!phase || p.phase === phase) && (!chance || p.chance === chance),
  );
}

export interface DrillState {
  box: number;
  due: string;
  attempts: number;
  successes: number;
  lastResult: 'pass' | 'fail' | null;
  lastSeen: string | null;
  /** Day a new drill took a slot, even if skipped. Absent on older reviews. */
  introducedAt?: string;
}

/** Days until the next review for each Leitner box (box 0 = again today). */
export const BOX_INTERVAL_DAYS = [0, 1, 3, 7, 16, 35];
export const MASTERED_BOX = 4;
export const NEW_PER_DAY = 10;

export function puzzleId(gameId: string, ply: number): string {
  return `${gameId}:${ply}`;
}

/**
 * A mistake worth a drill: a serious final class, a lost mate, or an objective
 * mistake/blunder that gives up material even when the rating curve softened it.
 * Entries older than classifier 5 lack `judged` and `materialLost`: the old rule.
 */
export function isDrillMove(m: Pick<MistakeRecord, 'classification' | 'missedMate' | 'judged' | 'materialLost'>): boolean {
  return (
    SERIOUS_CLASSES.includes(m.classification) ||
    m.missedMate !== null ||
    ((m.judged === 'mistake' || m.judged === 'blunder') && (m.materialLost ?? 0) >= 1)
  );
}

/** Build puzzles from the user's serious mistakes in reviewed games. */
export function buildPuzzles(games: StoredGame[], index: Record<string, ReviewIndexEntry>): Puzzle[] {
  const out: Puzzle[] = [];
  for (const g of games) {
    const entry = entryFor(index, g);
    if (!entry || !g.playerColor) continue;
    const missed = new Map(chancesFor(entry, g.playerColor).filter((c) => !c.taken).map((c) => [c.ply + 1, c.kind]));
    for (const m of entry.mistakes) {
      if (m.color !== g.playerColor || !m.bestMove) continue;
      if (!isDrillMove(m)) continue;
      out.push({
        id: puzzleId(g.id, m.ply),
        gameId: g.id,
        ply: m.ply,
        moveNumber: m.moveNumber,
        fen: m.fenBefore,
        color: m.color,
        playedSan: m.san,
        playedUci: m.uci,
        bestMove: m.bestMove,
        bestSan: m.bestSan,
        solutionSan: m.bestLineSan,
        goodMoves: m.goodMoves.length ? m.goodMoves : [m.bestMove],
        classification: m.classification,
        winLoss: m.winLoss,
        ratedWinLoss: m.ratedWinLoss ?? m.winLoss,
        winBefore: m.winBefore,
        evalBefore: m.evalBefore,
        phase: m.phase,
        motifs: m.motifs,
        chance: missed.get(m.ply) ?? null,
        opponent: g.playerColor === 'white' ? g.black : g.white,
        opening: g.opening ?? null,
      });
    }
  }
  return out;
}

export function loadDrillStates(): Record<string, DrillState> {
  const s = loadJSON<Record<string, DrillState>>(KEYS.drills, {});
  return s && typeof s === 'object' ? s : {};
}

export function saveDrillStates(states: Record<string, DrillState>): void {
  saveJSON(KEYS.drills, states);
}

/** A hint earns a review tomorrow without advancing. A failure resets the box. */
export function gradeDrill(prev: DrillState | undefined, correct: boolean, now = new Date(), hinted = false): DrillState {
  const current = prev?.box ?? 0;
  const box = !correct ? 0 : hinted ? current : Math.min(current + 1, BOX_INTERVAL_DAYS.length - 1);
  const days = hinted && correct ? 1 : BOX_INTERVAL_DAYS[box];
  const due = days ? new Date(now.getFullYear(), now.getMonth(), now.getDate() + days) : now;
  return {
    box,
    due: due.toISOString(),
    introducedAt: prev?.attempts ? prev.introducedAt : now.toISOString(),
    attempts: (prev?.attempts ?? 0) + 1,
    successes: (prev?.successes ?? 0) + (correct ? 1 : 0),
    lastResult: correct ? 'pass' : 'fail',
    lastSeen: now.toISOString(),
  };
}

export function recordDrillResult(id: string, correct: boolean, now = new Date(), hinted = false): DrillState {
  const states = loadDrillStates();
  const next = gradeDrill(states[id], correct, now, hinted);
  states[id] = next;
  saveDrillStates(states);
  return next;
}

export function isDue(state: DrillState | undefined, now: Date = new Date()): boolean {
  return !state || new Date(state.due).setHours(0, 0, 0, 0) <= now.getTime();
}

function introducedToday(state: DrillState, today: string): boolean {
  return !!state.introducedAt && new Date(state.introducedAt).toDateString() === today;
}

/** Reserve a slot on display so skipping and switching filters cannot bypass the cap. */
export function introduceDrill(id: string, now = new Date()): void {
  const states = loadDrillStates();
  const prev = states[id];
  if (prev && (prev.attempts || introducedToday(prev, now.toDateString()))) return;
  const at = now.toISOString();
  states[id] = { box: 0, due: at, attempts: 0, successes: 0, lastResult: null, lastSeen: null, introducedAt: at };
  saveDrillStates(states);
}

// Count across all drills, even when the current queue is filtered.
function dailyAllowance(states: Record<string, DrillState>, now: Date) {
  const today = now.toDateString();
  let used = Object.values(states).filter((s) => introducedToday(s, today)).length;
  return (s: DrillState | undefined): boolean => {
    if (s && (s.attempts || introducedToday(s, today))) return true;
    if (used >= NEW_PER_DAY) return false;
    used++;
    return true;
  };
}

/** Due puzzles: failed ones first, then new ones (biggest blunders first), then scheduled. */
export function duePuzzles(puzzles: Puzzle[], states: Record<string, DrillState>, now: Date = new Date()): Puzzle[] {
  const rank = (p: Puzzle) => {
    const s = states[p.id];
    if (!s?.attempts) return 1;
    if (s.lastResult === 'fail') return 0;
    return 2;
  };
  const admit = dailyAllowance(states, now);
  return puzzles
    .filter((p) => isDue(states[p.id], now))
    .sort((a, b) => rank(a) - rank(b) || b.winLoss - a.winLoss)
    .filter((p) => admit(states[p.id]));
}

export interface DrillStats {
  total: number;
  due: number;
  fresh: number;
  waiting: number;
  mastered: number;
}

export function drillStats(puzzles: Puzzle[], states: Record<string, DrillState>, now: Date = new Date()): DrillStats {
  const admit = dailyAllowance(states, now);
  let waiting = 0;
  let due = 0;
  let fresh = 0;
  let mastered = 0;
  for (const p of puzzles) {
    const s = states[p.id];
    if (!s?.attempts) fresh++;
    if (isDue(s, now)) {
      if (admit(s)) due++;
      else waiting++;
    }
    if (s && s.box >= MASTERED_BOX) mastered++;
  }
  return { total: puzzles.length, due, fresh, waiting, mastered };
}

export type MoveVerdict = 'best' | 'good' | 'played' | 'unknown';

/** Instant check against stored data: engine best, MultiPV within the window, or the original mistake. */
export function checkDrillMove(p: Puzzle, uci: string): MoveVerdict {
  if (sameMove(uci, p.bestMove)) return 'best';
  if (p.goodMoves.some((m) => sameMove(m, uci))) return 'good';
  if (sameMove(uci, p.playedUci)) return p.winLoss <= THRESHOLDS.inaccuracy ? 'good' : 'played';
  return 'unknown';
}

/**
 * Re-check an unknown move with the engine: accept it if the position after it
 * is within the review inaccuracy threshold of the stored pre-move evaluation.
 */
export async function recheckDrillMove(
  p: Puzzle,
  fenAfter: string,
  engine: ChessEngine,
  opts: { depth?: number; signal?: AbortSignal } = {},
): Promise<{ accepted: boolean; winLoss: number }> {
  const terminal = terminalOf(fenAfter);
  if (terminal === 'checkmate') return { accepted: true, winLoss: 0 };
  const before = positionWinFor({ score: p.evalBefore, fen: p.fen }, p.color);
  let afterWin: number;
  if (terminal === 'draw') afterWin = 50;
  else {
    const res = await engine.analyze(fenAfter, { depth: opts.depth ?? 14, multiPv: 1, signal: opts.signal });
    const score = res.lines[0]?.score ?? { type: 'cp' as const, value: 0 };
    afterWin = positionWinFor({ score, fen: fenAfter }, p.color);
  }
  const winLoss = Math.max(0, before - afterWin);
  return { accepted: winLoss <= THRESHOLDS.inaccuracy, winLoss };
}
