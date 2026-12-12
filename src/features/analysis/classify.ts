import type { AnalysisResult } from '../../engine/types';
import { terminalOf } from '../review/analyze';
import { startsInBook, type OpeningBook } from '../review/book';
import { fenTurn } from '../review/classify';
import { classifyPly, classifyWithoutEngine } from '../review/moveClass';
import type { MoveClass, PositionEval, ReviewSettings } from '../review/types';
import type { MoveLine } from './line';

/**
 * Live move classification on the analysis board. Every engine result (live
 * analysis or the "Classificar lances" batch) is cached per position; a move is
 * labelled with the review's own classifier (`classifyPly`) once both the
 * position before and after it have been searched to `MIN_CLASSIFY_DEPTH`.
 * Book and Forced moves need no engine at all.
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
  const pos: PositionEval | null = terminal
    ? {
        fen,
        terminal,
        depth: 0,
        bestMove: null,
        lines: [],
        score: terminal === 'checkmate' ? { type: 'mate', value: fenTurn(fen) === 'white' ? -1 : 1 } : { type: 'cp', value: 0 },
      }
    : null;
  if (terminalMemo.size > 5000) terminalMemo.clear();
  terminalMemo.set(key, pos);
  return pos;
}

/** Usable evaluation of a position: terminal, or cached at ≥ MIN_CLASSIFY_DEPTH. */
export function evalAt(fen: string, cache: EvalCache): PositionEval | null {
  const t = terminalEval(fen);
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

function signature(p: PositionEval): string {
  return `${p.depth}:${p.lines.map((l) => `${l.score.type}${l.score.value}${l.pv[0] ?? ''}`).join(',')}`;
}

/**
 * Class of every move of `line` (null = not enough engine data yet). Book is a
 * contiguous prefix from the first move (or from a book start position).
 */
export function classifyLine(line: MoveLine, cache: EvalCache, book: OpeningBook | null): (LineMoveClass | null)[] {
  const out: (LineMoveClass | null)[] = [];
  let chain = startsInBook(line.startFen, book);
  let prevLoss: number | null = null;
  for (let i = 0; i < line.plies.length; i++) {
    const ply = line.plies[i];
    const fenBefore = i === 0 ? line.startFen : line.plies[i - 1].fen;
    const inBook = chain && !!book?.has(ply.fen);
    const before = evalAt(fenBefore, cache);
    const after = evalAt(ply.fen, cache);
    let result: LineMoveClass | null;
    if (before && after && !before.terminal) {
      const key: string = `${evalKey(fenBefore)}|${ply.uci}|${signature(before)}|${signature(after)}|${inBook ? 1 : 0}|${prevLoss?.toFixed(1) ?? '-'}`;
      result = plyMemo.get(key) ?? null;
      if (!result) {
        const r = classifyPly({ before, after, uci: ply.uci, mover: fenTurn(fenBefore), inBook, prevOpponentLoss: prevLoss });
        result = { classification: r.classification, winLoss: r.judgement.winLoss };
        if (plyMemo.size > 5000) plyMemo.clear();
        plyMemo.set(key, result);
      }
    } else {
      const cls = classifyWithoutEngine(fenBefore, inBook);
      result = cls ? { classification: cls, winLoss: null } : null;
    }
    chain = result?.classification === 'book';
    prevLoss = result?.winLoss ?? null;
    out.push(result);
  }
  return out;
}

/** Positions of `line` the batch still has to analyze (deduplicated, terminal and already-deep ones skipped). */
export function positionsToAnalyze(line: MoveLine, cache: EvalCache, depth = BATCH_SETTINGS.depth): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const fen of [line.startFen, ...line.plies.map((p) => p.fen)]) {
    const key = evalKey(fen);
    if (seen.has(key)) continue;
    seen.add(key);
    if (terminalEval(fen)) continue;
    const e = cache[key];
    if (e && e.depth >= depth && e.lines.length >= BATCH_SETTINGS.multiPv) continue;
    out.push(fen);
  }
  return out;
}
