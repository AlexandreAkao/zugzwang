import type { ChessEngine } from '../../engine/types';
import type { StoredGame } from '../../lib/games';
import { loadJSON, saveJSON } from '../../lib/storage';
import { terminalOf } from './analyze';
import { positionWinFor, sameMove, THRESHOLDS } from './classify';
import { KEYS } from './store';
import { SERIOUS_CLASSES, type Color, type MoveClass, type Motif, type Phase, type ReviewIndexEntry } from './types';
import type { Score } from '../../engine/types';

/**
 * "Treinar meus erros": every Erro, Perdeu (miss) or Blunder (or missed/allowed
 * mate) the user made becomes a "find the best move" puzzle, scheduled with a
 * Leitner system.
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
  winBefore: number;
  evalBefore: Score;
  phase: Phase;
  motifs: Motif[];
  opponent: string;
  opening: string | null;
}

export interface DrillState {
  box: number;
  due: string;
  attempts: number;
  successes: number;
  lastResult: 'pass' | 'fail' | null;
  lastSeen: string | null;
  /** Absent on older drills, which do not consume a new slot on review. */
  firstAttemptAt?: string;
}

/** Days until the next review for each Leitner box (box 0 = again today). */
export const BOX_INTERVAL_DAYS = [0, 1, 3, 7, 16, 35];
export const MASTERED_BOX = 4;
export const NEW_PER_DAY = 10;

export function puzzleId(gameId: string, ply: number): string {
  return `${gameId}:${ply}`;
}

/** Build puzzles from the user's serious mistakes in reviewed games. */
export function buildPuzzles(games: StoredGame[], index: Record<string, ReviewIndexEntry>): Puzzle[] {
  const out: Puzzle[] = [];
  for (const g of games) {
    const entry = index[g.id];
    if (!entry || !g.playerColor) continue;
    for (const m of entry.mistakes) {
      if (m.color !== g.playerColor || !m.bestMove) continue;
      const serious = SERIOUS_CLASSES.includes(m.classification) || m.missedMate !== null;
      if (!serious) continue;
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
        winBefore: m.winBefore,
        evalBefore: m.evalBefore,
        phase: m.phase,
        motifs: m.motifs,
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
    firstAttemptAt: prev ? prev.firstAttemptAt : now.toISOString(),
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

// Count across all drills, even when the current queue is filtered.
function newSlots(states: Record<string, DrillState>, now: Date): number {
  const today = now.toDateString();
  const used = Object.values(states).filter((s) => s.firstAttemptAt && new Date(s.firstAttemptAt).toDateString() === today);
  return Math.max(0, NEW_PER_DAY - used.length);
}

/** Due puzzles: failed ones first, then new ones (biggest blunders first), then scheduled. */
export function duePuzzles(puzzles: Puzzle[], states: Record<string, DrillState>, now: Date = new Date()): Puzzle[] {
  const rank = (p: Puzzle) => {
    const s = states[p.id];
    if (!s) return 1;
    if (s.lastResult === 'fail') return 0;
    return 2;
  };
  let slots = newSlots(states, now);
  return puzzles
    .filter((p) => isDue(states[p.id], now))
    .sort((a, b) => rank(a) - rank(b) || b.winLoss - a.winLoss)
    .filter((p) => states[p.id] || slots-- > 0);
}

export interface DrillStats {
  total: number;
  due: number;
  fresh: number;
  waiting: number;
  mastered: number;
}

export function drillStats(puzzles: Puzzle[], states: Record<string, DrillState>, now: Date = new Date()): DrillStats {
  let due = 0;
  let fresh = 0;
  let mastered = 0;
  for (const p of puzzles) {
    const s = states[p.id];
    if (!s) fresh++;
    if (isDue(s, now)) due++;
    if (s && s.box >= MASTERED_BOX) mastered++;
  }
  const waiting = Math.max(0, fresh - newSlots(states, now));
  return { total: puzzles.length, due: due - waiting, fresh, waiting, mastered };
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
