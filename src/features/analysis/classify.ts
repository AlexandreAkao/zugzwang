import type { AnalysisResult, PositionHistory } from '../../engine/types';
import { terminalOf, terminalPosition, terminalsAlong } from '../review/analyze';
import { startsInBook, type OpeningBook } from '../review/book';
import { fenTurn } from '../review/classify';
import { gameCurve, type GameCurve } from '../review/ratingCurve';
import { classifyPly, classifyWithoutEngine } from '../review/moveClass';
import type { MoveClass, MoveReview, PositionEval, ReviewSettings, TerminalKind } from '../review/types';
import type { MoveLine, Ply } from './line';

/**
 * Live move classification on the analysis board. Every engine result (live
 * analysis or the "Classificar lances" batch) is cached per position; a move is
 * labelled with the review's own classifier (`classifyPly`) once both the
 * position before and after it have been searched to `MIN_CLASSIFY_DEPTH`.
 * Book and Forced moves need no engine at all.
 *
 * A game opened from its review shows the review's own classes for the moves
 * it shares with the review (`classesFromReview`), so both screens agree; only
 * moves played on the board after that are classified here.
 */

/** Minimum search depth of both positions before a move is judged by the engine. */
export const MIN_CLASSIFY_DEPTH = 12;

/** Settings of the quick "Classificar lances" batch (MultiPV 2 so Great and Brilliant can be detected). */
export const BATCH_SETTINGS: ReviewSettings = { depth: MIN_CLASSIFY_DEPTH, movetimeMs: null, multiPv: 2 };

/** Engine results per position (`evalKey`). */
export type EvalCache = Readonly<Record<string, PositionEval>>;

/** Cache key of a FEN: everything but the move counters. */
export function evalKey(fen: string): string {
  return fen.trim().split(/\s+/).slice(0, 4).join(' ');
}

/** A (live or final) engine result as a stored position evaluation. */
export function toPositionEval(res: AnalysisResult): PositionEval {
  const lines = [...res.lines].sort((a, b) => a.multipv - b.multipv).map((l) => ({ ...l, pv: l.pv.slice(0, 10) }));
  return {
    fen: res.fen,
    depth: res.depth || lines[0]?.depth || 0,
    bestMove: res.bestMove ?? lines[0]?.pv[0] ?? null,
    lines,
    score: lines[0]?.score ?? { type: 'cp', value: 0 },
  };
}

/**
 * Add `pos` to the cache when it is deeper than what is there (or as deep with
 * more MultiPV lines). Returns the same object when nothing changed, so React
 * state updates bail out.
 */
export function rememberEval(cache: EvalCache, pos: PositionEval): EvalCache {
  if (pos.terminal || pos.lines.length === 0 || pos.depth < MIN_CLASSIFY_DEPTH) return cache;
  const key = evalKey(pos.fen);
  const old = cache[key];
  if (old && (old.depth > pos.depth || (old.depth === pos.depth && old.lines.length >= pos.lines.length))) return cache;
  return { ...cache, [key]: pos };
}

const terminalMemo = new Map<string, PositionEval | null>();

/** Checkmate / draw positions are scored without the engine (same convention as the review). */
function terminalEval(fen: string): PositionEval | null {
  const key = evalKey(fen);
  if (terminalMemo.has(key)) return terminalMemo.get(key) ?? null;
  const terminal = terminalOf(fen);
  const pos = terminal ? terminalPosition(fen, terminal) : null;
  if (terminalMemo.size > 5000) terminalMemo.clear();
  terminalMemo.set(key, pos);
  return pos;
}

const lineTerminalMemo = new WeakMap<readonly Ply[], (TerminalKind | undefined)[]>();

/** Terminal flag of every position of a line (`[start, after ply 1, …]`), threefold repetition included. */
function lineTerminals(line: Pick<MoveLine, 'startFen' | 'plies'>): (TerminalKind | undefined)[] {
  let out = lineTerminalMemo.get(line.plies);
  if (!out) {
    out = terminalsAlong(line.startFen, line.plies.map((p) => p.uci));
    lineTerminalMemo.set(line.plies, out);
  }
  return out;
}

/**
 * Usable evaluation of a position: terminal, or cached at ≥ MIN_CLASSIFY_DEPTH.
 * `lineTerminal` is the flag the position has in its line (a threefold
 * repetition is invisible in the FEN alone).
 */
export function evalAt(fen: string, cache: EvalCache, lineTerminal?: TerminalKind): PositionEval | null {
  const t = terminalEval(fen) ?? (lineTerminal ? terminalPosition(fen, lineTerminal) : null);
  if (t) return t;
  const e = cache[evalKey(fen)];
  return e && e.depth >= MIN_CLASSIFY_DEPTH ? { ...e, fen } : null;
}

export interface LineMoveClass {
  classification: MoveClass;
  /** Mover's win% loss (null for Book/Forced labels given without the engine). */
  winLoss: number | null;
}

const plyMemo = new Map<string, LineMoveClass>();

/** Memo key of a position's engine result: depth, and every line's score and whole PV (the tactical Brilliant reads past the first move). */
function signature(p: PositionEval): string {
  return `${p.depth}:${p.lines.map((l) => `${l.score.type}${l.score.value}:${l.pv.join(' ')}`).join(',')}`;
}

/**
 * The review's classes for the moves `line` shares with it: the longest prefix
 * of the reviewed moves that the line plays from the same start position. A
 * move matches when it reaches the same position (so a rook move from e1 to h1
 * is never castling, whatever its UCI looks like). The loss is the one the
 * review shows next to the class (the mover's curve).
 */
export function classesFromReview(
  moves: readonly Pick<MoveReview, 'fenBefore' | 'fenAfter' | 'classification' | 'ratedWinLoss'>[],
  line: Pick<MoveLine, 'startFen' | 'plies'>,
): LineMoveClass[] {
  if (moves.length === 0 || evalKey(moves[0].fenBefore) !== evalKey(line.startFen)) return [];
  const out: LineMoveClass[] = [];
  for (let i = 0; i < Math.min(moves.length, line.plies.length); i++) {
    if (evalKey(moves[i].fenAfter) !== evalKey(line.plies[i].fen)) break;
    out.push({ classification: moves[i].classification, winLoss: moves[i].ratedWinLoss });
  }
  return out;
}

/**
 * Class of every move of `line` (null = not enough engine data yet). Book is a
 * contiguous prefix from the first move (or from a book start position).
 * `fixed` gives the classes of the first moves (the review's, see
 * `classesFromReview`); the moves after them follow on from those classes.
 */
export function classifyLine(
  line: MoveLine,
  cache: EvalCache,
  book: OpeningBook | null,
  curve: GameCurve = gameCurve(line.headers ?? {}),
  fixed: readonly LineMoveClass[] = [],
): (LineMoveClass | null)[] {
  const out: (LineMoveClass | null)[] = [];
  let chain = startsInBook(line.startFen, book);
  let prevClass: MoveClass | null = null;
  const terminals = lineTerminals(line);
  for (let i = 0; i < line.plies.length; i++) {
    const ply = line.plies[i];
    if (i < fixed.length) {
      chain = fixed[i].classification === 'book';
      prevClass = fixed[i].classification;
      out.push(fixed[i]);
      continue;
    }
    const fenBefore = i === 0 ? line.startFen : line.plies[i - 1].fen;
    const inBook = chain && !!book?.has(ply.fen);
    const before = evalAt(fenBefore, cache, terminals[i]);
    const after = evalAt(ply.fen, cache, terminals[i + 1]);
    let result: LineMoveClass | null;
    if (before && after && !before.terminal) {
      const mover = fenTurn(fenBefore);
      const k = curve[mover];
      const key: string = `${evalKey(fenBefore)}|${ply.uci}|${signature(before)}|${signature(after)}|${inBook ? 1 : 0}|${prevClass ?? '-'}|${k}`;
      result = plyMemo.get(key) ?? null;
      if (!result) {
        const r = classifyPly({ before, after, uci: ply.uci, mover, inBook, prevOpponentClass: prevClass, k });
        result = { classification: r.classification, winLoss: r.judgement.rated.winLoss };
        if (plyMemo.size > 5000) plyMemo.clear();
        plyMemo.set(key, result);
      }
    } else {
      const cls = classifyWithoutEngine(fenBefore, inBook);
      result = cls ? { classification: cls, winLoss: null } : null;
    }
    chain = result?.classification === 'book';
    prevClass = result?.classification ?? null;
    out.push(result);
  }
  return out;
}

export interface BatchTarget {
  fen: string;
  /** Moves of the line up to this position, for the engine (undefined at the start position). */
  history?: PositionHistory;
}

/**
 * Positions of `line` the batch still has to analyze (deduplicated, terminal and
 * already-deep ones skipped). `from` skips the first moves, whose classes are
 * already known: the batch then starts at the position before move `from + 1`.
 */
export function positionsToAnalyze(line: MoveLine, cache: EvalCache, depth = BATCH_SETTINGS.depth, from = 0): BatchTarget[] {
  if (from > 0 && from >= line.plies.length) return []; // every move is known: no position is needed
  const seen = new Set<string>();
  const out: BatchTarget[] = [];
  const terminals = lineTerminals(line);
  const fens = [line.startFen, ...line.plies.map((p) => p.fen)];
  for (let i = from; i < fens.length; i++) {
    const fen = fens[i];
    const key = evalKey(fen);
    if (seen.has(key)) continue;
    seen.add(key);
    if (terminals[i] || terminalEval(fen)) continue;
    const e = cache[key];
    if (e && e.depth >= depth && e.lines.length >= BATCH_SETTINGS.multiPv) continue;
    out.push(i === 0 ? { fen } : { fen, history: { start: line.startFen, moves: line.plies.slice(0, i).map((p) => p.uci) } });
  }
  return out;
}
