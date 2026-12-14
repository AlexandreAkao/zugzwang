import { describe, expect, it, vi } from 'vitest';
import { setLocale } from '../i18n/index.ts';
import { StockfishEngine, type EngineWorker } from './stockfish.ts';
import type { AnalysisResult } from './types.ts';

/** Scripted fake of the Stockfish worker: answers handshakes and replays canned search output. */
class FakeWorker implements EngineWorker {
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: ErrorEvent) => void) | null = null;
  readonly sent: string[] = [];
  terminated = false;
  failOn?: string;
  /** Info lines emitted for each `go`, followed by `bestmove`. */
  script: { info: string[]; best: string; hold?: boolean } = { info: [], best: 'e2e4' };
  private pendingBest: string | null = null;

  postMessage(cmd: string): void {
    this.sent.push(cmd);
    if (cmd === this.failOn) {
      queueMicrotask(() => this.onerror?.({ message: 'offline' } as ErrorEvent));
      return;
    }
    if (cmd === 'uci') this.emit('id name Fake', 'uciok');
    else if (cmd === 'isready') this.emit('readyok');
    else if (cmd.startsWith('go')) {
      const { info, best, hold } = this.script;
      this.emit(...info);
      if (hold) this.pendingBest = best;
      else this.emit(`bestmove ${best}`);
    } else if (cmd === 'stop' && this.pendingBest) {
      const best = this.pendingBest;
      this.pendingBest = null;
      this.emit(`bestmove ${best}`);
    }
  }

  terminate(): void {
    this.terminated = true;
  }

  private emit(...lines: string[]): void {
    for (const line of lines) {
      queueMicrotask(() => this.onmessage?.({ data: line } as MessageEvent));
    }
  }
}

const BLACK_TO_MOVE = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';

function setup() {
  const worker = new FakeWorker();
  const engine = new StockfishEngine(() => worker);
  return { worker, engine };
}

describe('StockfishEngine', () => {
  it('discards a failed boot, then shares and caches the next successful boot', async () => {
    const failed = new FakeWorker();
    failed.failOn = 'uci';
    const factory = vi.fn(() => new FakeWorker()).mockReturnValueOnce(failed);
    const engine = new StockfishEngine(factory);
    await expect(engine.ready()).rejects.toThrow('Falha ao carregar o Stockfish: offline');
    expect(failed.terminated).toBe(true);
    const retry = engine.ready();
    expect(engine.ready()).toBe(retry);
    await retry;
    await engine.bestMove(BLACK_TO_MOVE);
    expect(factory).toHaveBeenCalledTimes(2);
  });

  it('can retry even if constructing the worker throws', async () => {
    const factory = vi.fn(() => new FakeWorker()).mockImplementationOnce(() => { throw new Error('blocked'); });
    const engine = new StockfishEngine(factory);
    await expect(engine.ready()).rejects.toThrow('Falha ao carregar o Stockfish: blocked');
    await expect(engine.analyze(BLACK_TO_MOVE)).resolves.toMatchObject({ fen: BLACK_TO_MOVE });
  });

  it.each([
    ['pt-BR', 'Erro do Stockfish ao analisar a posição: offline'],
    ['en', 'Stockfish failed to analyze the position: offline'],
  ] as const)('reports search errors in %s and restores options on a fresh worker', async (locale, message) => {
    setLocale(locale);
    const failed = new FakeWorker();
    failed.failOn = 'go depth 10';
    const next = new FakeWorker();
    const engine = new StockfishEngine(vi.fn(() => next).mockReturnValueOnce(failed));
    const opts = { depth: 10, multiPv: 3 };
    await expect(engine.analyze(BLACK_TO_MOVE, opts)).rejects.toThrow(message);
    expect(failed.terminated).toBe(true);
    await engine.analyze(BLACK_TO_MOVE, opts);
    expect(next.sent).toContain('setoption name MultiPV value 3');
    expect(next.sent).toContain('setoption name Skill Level value 20');
  });

  it('settles readiness if a batch is interrupted during startup', async () => {
    const { worker, engine } = setup();
    const ready = engine.ready();
    engine.dispose();
    await expect(ready).rejects.toThrow('Engine disposed');
    expect(worker.terminated).toBe(true);
    expect(worker.sent).toEqual(['uci']);
  });

  it('handshakes with uci/isready', async () => {
    const { worker, engine } = setup();
    await engine.ready();
    expect(worker.sent[0]).toBe('uci');
    expect(worker.sent).toContain('isready');
  });

  it('aggregates MultiPV lines, normalizes to White POV and sorts by multipv', async () => {
    const { worker, engine } = setup();
    worker.script = {
      info: [
        'info depth 10 multipv 1 score cp 30 pv e7e5 g1f3',
        'info depth 10 multipv 2 score cp 10 pv c7c5',
        'info depth 10 multipv 3 score cp -5 pv e7e6',
        'info depth 11 multipv 2 score cp 20 pv c7c5 g1f3',
        'info depth 11 currmove e7e5 currmovenumber 1',
        'info depth 11 multipv 1 score cp 25 pv e7e5 g1f3 b8c6',
      ],
      best: 'e7e5',
    };
    const updates: AnalysisResult[] = [];
    const result = await engine.analyze(BLACK_TO_MOVE, { depth: 11, multiPv: 3, onUpdate: (r) => updates.push(r) });
    expect(worker.sent).toContain('setoption name MultiPV value 3');
    expect(worker.sent).toContain(`position fen ${BLACK_TO_MOVE}`);
    expect(worker.sent).toContain('go depth 11');
    expect(result.bestMove).toBe('e7e5');
    expect(result.depth).toBe(11);
    expect(result.lines.map((l) => l.multipv)).toEqual([1, 2, 3]);
    expect(result.lines.map((l) => l.score.value)).toEqual([-25, -20, 5]);
    expect(result.lines[0].pv).toEqual(['e7e5', 'g1f3', 'b8c6']);
    expect(updates.length).toBeGreaterThan(0);
  });

  it('serializes requests per instance', async () => {
    const { worker, engine } = setup();
    worker.script = { info: ['info depth 1 score cp 10 pv e2e4'], best: 'e2e4' };
    const a = engine.analyze('8/8/8/8/8/8/4K3/7k w - - 0 1', { depth: 1 });
    const b = engine.analyze('8/8/8/8/8/8/4K3/6k1 w - - 0 1', { depth: 1 });
    await Promise.all([a, b]);
    const positions = worker.sent.filter((c) => c.startsWith('position') || c.startsWith('go'));
    expect(positions).toEqual([
      'position fen 8/8/8/8/8/8/4K3/7k w - - 0 1',
      'go depth 1',
      'position fen 8/8/8/8/8/8/4K3/6k1 w - - 0 1',
      'go depth 1',
    ]);
  });

  it('rejects with AbortError on abort and keeps working afterwards', async () => {
    const { worker, engine } = setup();
    await engine.ready();
    worker.script = { info: ['info depth 3 score cp 10 pv e2e4'], best: 'e2e4', hold: true };
    const ctrl = new AbortController();
    const pending = engine.analyze('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', { signal: ctrl.signal });
    await new Promise((r) => setTimeout(r, 0));
    ctrl.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(worker.sent).toContain('stop');

    worker.script = { info: ['info depth 2 score cp 5 pv d2d4'], best: 'd2d4' };
    const next = await engine.analyze('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', { depth: 2 });
    expect(next.bestMove).toBe('d2d4');
  });

  it('rejects immediately when the signal is already aborted', async () => {
    const { engine } = setup();
    const ctrl = new AbortController();
    ctrl.abort();
    await expect(engine.analyze('8/8/8/8/8/8/4K3/7k w - - 0 1', { signal: ctrl.signal })).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('applies strength options for bestMove and restores them for analysis', async () => {
    const { worker, engine } = setup();
    worker.script = { info: [], best: 'g1f3' };
    const move = await engine.bestMove('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', { skillLevel: 5, elo: 1500, movetimeMs: 200 });
    expect(move).toBe('g1f3');
    expect(worker.sent).toEqual(expect.arrayContaining([
      'setoption name Skill Level value 5',
      'setoption name UCI_LimitStrength value true',
      'setoption name UCI_Elo value 1500',
      'go movetime 200',
    ]));
    await engine.analyze('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', { depth: 1 });
    expect(worker.sent).toContain('setoption name UCI_LimitStrength value false');
    expect(worker.sent).toContain('setoption name Skill Level value 20');
  });

  it('returns null bestMove for positions without legal moves', async () => {
    const { worker, engine } = setup();
    worker.script = { info: ['info depth 0 score mate 0'], best: '(none)' };
    // Fool's mate: White is checkmated.
    const res = await engine.analyze('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3');
    expect(res.bestMove).toBeNull();
    expect(res.lines[0].score).toEqual({ type: 'mate', value: -1 });
  });

  it('sends the game history as position … moves …', async () => {
    const { worker, engine } = setup();
    worker.script = { info: ['info depth 1 score cp 10 pv g1f3'], best: 'g1f3' };
    const afterE4E5 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
    await engine.analyze(afterE4E5, { depth: 1, history: { start: 'startpos', moves: ['e2e4', 'e7e5'] } });
    await engine.bestMove(afterE4E5, { movetimeMs: 100, history: { start: 'startpos', moves: ['e2e4', 'e7e5'] } });
    await engine.analyze(afterE4E5, { depth: 1 });
    expect(worker.sent.filter((c) => c.startsWith('position'))).toEqual([
      'position startpos moves e2e4 e7e5',
      'position startpos moves e2e4 e7e5',
      `position fen ${afterE4E5}`,
    ]);
  });

  it('starts a new game with ucinewgame + isready, queued before the next search', async () => {
    const { worker, engine } = setup();
    worker.script = { info: [], best: 'e2e4' };
    const reset = engine.newGame();
    const move = engine.bestMove('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
    await Promise.all([reset, move]);
    const tail = worker.sent.slice(worker.sent.indexOf('ucinewgame'));
    expect(tail[1]).toBe('isready');
    expect(tail.indexOf('ucinewgame')).toBeLessThan(tail.findIndex((c) => c.startsWith('position')));
  });

  it('rejects pending work on dispose', async () => {
    const { worker, engine } = setup();
    await engine.ready();
    worker.script = { info: [], best: 'e2e4', hold: true };
    const pending = engine.analyze('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
    await new Promise((r) => setTimeout(r, 0));
    engine.dispose();
    await expect(pending).rejects.toThrow('Engine disposed');
    expect(worker.terminated).toBe(true);
  });
});
