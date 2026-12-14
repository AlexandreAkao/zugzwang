import { createEngine, type ChessEngine } from '../../engine/index.ts';
import { analyzePosition, terminalPosition, terminalsAlong } from './analyze.ts';
import type { ParsedGame } from './pgn.ts';
import type { PositionEval, ReviewSettings } from './types.ts';

const BLOCK_SIZE = 8;
const PREVIEW_DEPTH = 10;

/** Each worker has its own WASM heap and 32 MB hash. Leave headroom for the board. */
export function reviewWorkerLimit(cores: number, memoryGB?: number, mobile = false): number {
  if (!(cores >= 4) || (memoryGB != null && memoryGB <= 2)) return 1;
  if (mobile || (memoryGB != null && memoryGB <= 4)) return 2;
  return Math.min(4, Math.floor(cores / 2));
}

function deviceLimit(): number {
  const device = navigator as Navigator & { deviceMemory?: number };
  return reviewWorkerLimit(device.hardwareConcurrency, device.deviceMemory, window.matchMedia?.('(pointer: coarse)').matches);
}

interface BatchOptions {
  /** Updated in place, indexed by ply. Only final evaluations go into this array. */
  positions: (PositionEval | null)[];
  signal: AbortSignal;
  onProgress: (done: number) => void;
  onPreview?: (positions: PositionEval[], settings: ReviewSettings) => void;
  workerLimit?: number;
  factory?: () => ChessEngine;
}

/** Process adjacent positions together for hash reuse. Faster workers claim more blocks. */
export async function runReviewBatch(
  game: ParsedGame,
  settings: ReviewSettings,
  { positions, signal, onProgress, onPreview, workerLimit = deviceLimit(), factory = createEngine }: BatchOptions,
): Promise<PositionEval[]> {
  signal.throwIfAborted();
  const { fens, startFen } = game;
  const moves = game.plies.map((p) => p.uci);
  const terminals = terminalsAlong(startFen, moves);
  const pending: number[] = [];
  fens.forEach((fen, i) => {
    const terminal = terminals[i];
    if (terminal) positions[i] = terminalPosition(fen, terminal);
    else if (!positions[i]) pending.push(i);
  });
  let done = fens.length - pending.length;
  onProgress(done);

  const preview = onPreview && workerLimit > 1 && pending.length >= 2 * BLOCK_SIZE &&
    (settings.movetimeMs !== null || settings.depth >= 14);
  const count = Math.min(workerLimit - (preview ? 1 : 0), Math.ceil(pending.length / BLOCK_SIZE));
  const engines = new Set<ChessEngine>();
  let closed = false;
  function close() {
    closed = true;
    for (const engine of engines) engine.dispose();
    engines.clear();
  }
  function evaluate(engine: ChessEngine, i: number, options: ReviewSettings) {
    const history = i ? { start: startFen, moves: moves.slice(0, i) } : undefined;
    return analyzePosition(fens[i], engine, options, signal, history);
  }

  let next = 0;
  async function consume(engine: ChessEngine) {
    while (!closed && next < pending.length) {
      const block = pending.slice(next, next + BLOCK_SIZE);
      next += BLOCK_SIZE;
      for (const i of block) {
        const position = await evaluate(engine, i, settings);
        if (closed) return;
        positions[i] = position;
        onProgress(++done);
        if (closed) return;
      }
    }
  }

  async function startWorker(slot: number) {
    let engine: ChessEngine;
    try {
      engine = factory();
      engines.add(engine);
      await engine.ready();
    } catch (error) {
      // A device may refuse additional WASM instances. No work has been claimed yet.
      if (slot === 0) throw error;
      return;
    }
    await consume(engine);
  }

  async function showPreview() {
    const engine = factory();
    engines.add(engine);
    await engine.ready();
    const quick = { ...settings, depth: PREVIEW_DEPTH, movetimeMs: null };
    const results: PositionEval[] = [];
    for (let i = 0; i < fens.length; i++) {
      if (closed) return;
      results.push(positions[i] ?? await evaluate(engine, i, quick));
    }
    if (!closed && done < fens.length) onPreview?.(results, quick);
    // Reuse the slot, especially on two-worker devices. Clear shallow search state first.
    if (!closed && next < pending.length) {
      await engine.newGame();
      return engine;
    }
  }

  signal.throwIfAborted();
  signal.addEventListener('abort', close, { once: true });
  try {
    const workers = Array.from({ length: count }, (_, slot) => startWorker(slot));
    if (preview) {
      // A slow or failed preview must never hold up the full review.
      const helper = await Promise.race([Promise.all(workers).then(() => undefined), showPreview().catch(() => undefined)]);
      if (helper && !closed) workers.push(consume(helper));
    }
    await Promise.all(workers);
    signal.throwIfAborted();
    // buildGameReview also checks the final count against the PGN before saving.
    return positions.filter((p): p is PositionEval => p !== null);
  } finally {
    signal.removeEventListener('abort', close);
    close();
  }
}
