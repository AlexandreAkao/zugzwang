import { Chess } from 'chess.js';
import type { AnalysisResult, AnalyzeOptions, ChessEngine, EngineLine, PlayOptions, PositionHistory } from './types.ts';
import { parseBestMove, parseInfoLine, positionCommand, sideToMove } from './uci.ts';
import { defineMessages, msg } from '../i18n/index.ts';

const ENGINE_MESSAGES = defineMessages({
  'pt-BR': {
    cancelled: 'A análise foi cancelada',
    loadFailed: (detail: string) => `Falha ao carregar o Stockfish${detail ? `: ${detail}` : ''}`,
    searchFailed: (detail: string) => `Erro do Stockfish ao analisar a posição${detail ? `: ${detail}` : ''}`,
  },
  en: {
    cancelled: 'The analysis was cancelled',
    loadFailed: (detail) => `Failed to load Stockfish${detail ? `: ${detail}` : ''}`,
    searchFailed: (detail) => `Stockfish failed to analyze the position${detail ? `: ${detail}` : ''}`,
  },
});

/** Minimal Worker surface used by the engine (lets tests inject a fake). */
export interface EngineWorker {
  postMessage(command: string): void;
  terminate(): void;
  onmessage: ((ev: MessageEvent) => void) | null;
  onerror: ((ev: ErrorEvent) => void) | null;
}

export type WorkerFactory = () => EngineWorker;

export const ENGINE_URL = `${import.meta.env?.BASE_URL ?? '/'}engine/stockfish-19-lite-single.js`;

export const defaultWorkerFactory: WorkerFactory = () => new Worker(ENGINE_URL) as unknown as EngineWorker;

const DEFAULT_DEPTH = 18;
const DEFAULT_PLAY_MOVETIME = 600;
const UPDATE_INTERVAL_MS = 100;
const MIN_ELO = 1320;
const MAX_ELO = 3190;

function abortError(): Error {
  const err = new Error(msg(ENGINE_MESSAGES).cancelled);
  err.name = 'AbortError';
  return err;
}

function countLegalMoves(fen: string): number | null {
  try {
    return new Chess(fen).moves().length;
  } catch {
    return null;
  }
}

interface SearchOutcome {
  bestMove: string | null;
  lines: EngineLine[];
  depth: number;
}

/** Stockfish (WASM, single-threaded lite build) running in a Web Worker, speaking UCI. */
export class StockfishEngine implements ChessEngine {
  private worker: EngineWorker | null = null;
  private readonly listeners = new Set<(line: string) => void>();
  private readyPromise: Promise<void> | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private failCurrent: ((err: Error) => void) | null = null;
  private searching = false;
  private disposed = false;
  private strengthKey = '';
  private multiPv = 1;
  private readonly createWorker: WorkerFactory;

  constructor(createWorker: WorkerFactory = defaultWorkerFactory) {
    this.createWorker = createWorker;
  }

  get isDisposed(): boolean {
    return this.disposed;
  }

  ready(): Promise<void> {
    if (this.disposed) return Promise.reject(new Error('Engine disposed'));
    this.readyPromise ??= this.boot().catch((err: unknown) => {
      if (this.disposed) throw err;
      this.resetWorker();
      throw new Error(msg(ENGINE_MESSAGES).loadFailed(err instanceof Error ? err.message : ''));
    });
    return this.readyPromise;
  }

  analyze(fen: string, opts: AnalyzeOptions = {}): Promise<AnalysisResult> {
    const { signal, onUpdate } = opts;
    const multiPv = Math.max(1, Math.min(5, Math.round(opts.multiPv ?? 1)));
    const go = opts.movetimeMs ? `go movetime ${Math.round(opts.movetimeMs)}` : `go depth ${Math.round(opts.depth ?? DEFAULT_DEPTH)}`;

    return new Promise<AnalysisResult>((resolve, reject) => {
      if (signal?.aborted) return reject(abortError());
      let settled = false;
      let running = false;
      const settle = (fn: () => void) => {
        if (settled) return;
        settled = true;
        signal?.removeEventListener('abort', onAbort);
        fn();
      };
      const onAbort = () => {
        settle(() => reject(abortError()));
        if (running) this.post('stop');
      };
      signal?.addEventListener('abort', onAbort, { once: true });

      this.enqueue(async () => {
        if (settled) return; // aborted while queued
        await this.ready();
        if (settled) return;
        this.setStrength(null);
        this.setMultiPv(multiPv);
        running = true;
        const expected = onUpdate ? Math.min(multiPv, countLegalMoves(fen) ?? multiPv) : multiPv;
        let lastEmit = 0;
        const outcome = await this.search(fen, opts.history, go, (lines, depth, latest) => {
          if (settled || !onUpdate) return;
          const now = Date.now();
          if (latest.multipv >= expected || now - lastEmit >= UPDATE_INTERVAL_MS) {
            lastEmit = now;
            onUpdate({ fen, depth, bestMove: lines[0]?.pv[0] ?? null, lines });
          }
        });
        running = false;
        settle(() => resolve({ fen, depth: outcome.depth, bestMove: outcome.bestMove, lines: outcome.lines }));
      }).catch((err: unknown) => {
        running = false;
        settle(() => reject(err instanceof Error ? err : new Error(String(err))));
      });
    });
  }

  bestMove(fen: string, opts: PlayOptions = {}): Promise<string | null> {
    return this.enqueue(async () => {
      await this.ready();
      this.setStrength(opts);
      this.setMultiPv(1);
      const movetime = Math.max(50, Math.round(opts.movetimeMs ?? DEFAULT_PLAY_MOVETIME));
      const outcome = await this.search(fen, opts.history, `go movetime ${movetime}`);
      return outcome.bestMove;
    });
  }

  newGame(): Promise<void> {
    return this.enqueue(async () => {
      await this.ready();
      this.post('ucinewgame');
      await this.sync();
    });
  }

  stop(): void {
    if (this.searching) this.post('stop');
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.failCurrent?.(new Error('Engine disposed'));
    this.resetWorker();
  }

  // --- internals -----------------------------------------------------------

  private resetWorker(): void {
    if (this.worker) {
      this.worker.onmessage = null;
      this.worker.onerror = null;
      this.worker.terminate();
      this.worker = null;
    }
    this.readyPromise = null;
    this.failCurrent = null;
    this.listeners.clear();
    this.strengthKey = '';
    this.multiPv = 1;
  }

  private enqueue<T>(job: () => Promise<T>): Promise<T> {
    const run = () => {
      if (this.disposed) return Promise.reject(new Error('Engine disposed'));
      return job();
    };
    const p = this.queue.then(run, run);
    this.queue = p.catch(() => undefined);
    return p;
  }

  private post(command: string): void {
    this.worker?.postMessage(command);
  }

  private async boot(): Promise<void> {
    const worker = this.createWorker();
    this.worker = worker;
    worker.onerror = (ev) => this.failCurrent?.(new Error(ev.message ?? ''));
    worker.onmessage = (ev: MessageEvent) => {
      const data = typeof ev.data === 'string' ? ev.data : String(ev.data);
      for (const line of data.split('\n')) {
        if (!line) continue;
        for (const listener of [...this.listeners]) listener(line);
      }
    };
    await this.waitFor('uci', 'uciok');
    this.post('setoption name Hash value 32');
    this.post('setoption name UCI_AnalyseMode value true');
    await this.sync();
    worker.onerror = (ev) => {
      this.failCurrent?.(new Error(msg(ENGINE_MESSAGES).searchFailed(ev.message ?? '')));
      this.resetWorker();
    };
  }

  /** Also settle the handshake if the review is cancelled during worker startup. */
  private waitFor(command: string, response: string): Promise<void> {
    if (this.disposed) return Promise.reject(new Error('Engine disposed'));
    return new Promise<void>((resolve, reject) => {
      const listener = (line: string) => {
        if (line.trim() !== response) return;
        this.listeners.delete(listener);
        this.failCurrent = null;
        resolve();
      };
      this.failCurrent = (err) => {
        this.listeners.delete(listener);
        this.failCurrent = null;
        reject(err);
      };
      this.listeners.add(listener);
      this.post(command);
    });
  }

  private sync(): Promise<void> {
    return this.waitFor('isready', 'readyok');
  }

  /** Applies play-strength options (null = full strength for analysis). Only sends changes. */
  private setStrength(opts: PlayOptions | null): void {
    const skill = opts?.skillLevel === undefined ? 20 : Math.max(0, Math.min(20, Math.round(opts.skillLevel)));
    const elo = opts?.elo === undefined ? null : Math.max(MIN_ELO, Math.min(MAX_ELO, Math.round(opts.elo)));
    const key = `${skill}|${elo ?? ''}`;
    if (key === this.strengthKey) return;
    this.strengthKey = key;
    this.post(`setoption name Skill Level value ${skill}`);
    if (elo === null) {
      this.post('setoption name UCI_LimitStrength value false');
    } else {
      this.post('setoption name UCI_LimitStrength value true');
      this.post(`setoption name UCI_Elo value ${elo}`);
    }
  }

  private setMultiPv(n: number): void {
    if (n === this.multiPv) return;
    this.multiPv = n;
    this.post(`setoption name MultiPV value ${n}`);
  }

  private search(
    fen: string,
    history: PositionHistory | undefined,
    goCommand: string,
    onInfo?: (lines: EngineLine[], depth: number, latest: EngineLine) => void,
  ): Promise<SearchOutcome> {
    const turn = sideToMove(fen);
    return new Promise<SearchOutcome>((resolve, reject) => {
      const byPv = new Map<number, EngineLine>();
      const snapshot = () => [...byPv.values()].sort((a, b) => a.multipv - b.multipv);
      const finish = () => {
        this.listeners.delete(listener);
        this.searching = false;
        this.failCurrent = null;
      };
      const listener = (line: string) => {
        if (line.startsWith('info ')) {
          const info = parseInfoLine(line, turn);
          if (!info || info.multipv > this.multiPv) return;
          // Ignore aspiration-window bounds once we have an exact score for this line.
          if (info.bound && byPv.has(info.multipv)) return;
          const prev = byPv.get(info.multipv);
          if (info.pv.length === 0 && prev && prev.pv.length > 0) return;
          const entry: EngineLine = { multipv: info.multipv, depth: info.depth, score: info.score, pv: info.pv };
          byPv.set(info.multipv, entry);
          const lines = snapshot();
          onInfo?.(lines, lines[0]?.depth ?? info.depth, entry);
          return;
        }
        const best = parseBestMove(line);
        if (best === undefined) return;
        finish();
        const lines = snapshot();
        resolve({ bestMove: best ?? null, lines, depth: lines[0]?.depth ?? 0 });
      };
      this.failCurrent = (err) => {
        finish();
        reject(err);
      };
      this.listeners.add(listener);
      this.searching = true;
      this.post(positionCommand(fen, history));
      this.post(goCommand);
    });
  }
}
