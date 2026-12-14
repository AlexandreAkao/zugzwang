import { describe, expect, it, vi } from 'vitest';
import { analyzePositions } from '../analyze.ts';
import { parseGame } from '../pgn.ts';
import { reviewWorkerLimit, runReviewBatch } from '../reviewBatch.ts';
import { DEFAULT_SETTINGS, type PositionEval } from '../types.ts';
import { fakeEngine } from './testUtils.ts';

const GAME = parseGame('1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d3 d6 6. O-O O-O 7. Re1 a6 8. b4 Ba7 9. h3 h6 10. Be3 Bxe3 *');
const MOVES = GAME.plies.map((p) => p.uci);

function setup() {
  const engines: ReturnType<typeof fakeEngine>[] = [];
  const ctrl = new AbortController();
  const positions: (PositionEval | null)[] = GAME.fens.map(() => null);
  const options = {
    workerLimit: 3,
    signal: ctrl.signal,
    positions,
    onProgress: vi.fn(),
    factory: () => {
      const engine = fakeEngine();
      engines.push(engine);
      return engine;
    },
  };
  return { options, engines, ctrl };
}

describe('review batch', () => {
  it('limits aggregate workers by available CPU, memory and touch devices', () => {
    expect(reviewWorkerLimit(2)).toBe(1);
    expect(reviewWorkerLimit(4)).toBe(2);
    expect(reviewWorkerLimit(6)).toBe(3);
    expect(reviewWorkerLimit(16, 8)).toBe(4);
    expect(reviewWorkerLimit(16, 2)).toBe(1);
    expect(reviewWorkerLimit(16, 4)).toBe(2);
    expect(reviewWorkerLimit(16, 8, true)).toBe(2);
  });

  it('merges out-of-order blocks by ply, retaining the full history even after resuming', async () => {
    const { options, engines } = setup();
    const expected = await analyzePositions(GAME.fens, fakeEngine(), DEFAULT_SETTINGS, { moves: MOVES });
    options.positions[4] = expected[4];
    options.positions[12] = expected[12];
    const result = await runReviewBatch(GAME, DEFAULT_SETTINGS, options);
    expect(engines).toHaveLength(3);
    expect(engines.every(e => e.disposed && e.calls.length > 0)).toBe(true);
    expect(engines.flatMap(e => e.calls).sort()).toEqual(GAME.fens.filter((_, i) => i !== 4 && i !== 12).sort());
    for (const engine of engines) {
      engine.calls.forEach((fen, j) => {
        const i = GAME.fens.indexOf(fen);
        expect(engine.histories[j]?.moves ?? []).toEqual(MOVES.slice(0, i));
      });
    }
    expect(options.onProgress.mock.calls.map(([done]) => done)).toEqual(Array.from({ length: 20 }, (_, i) => i + 2));
    expect(result).toEqual(expected);
  });

  it('scores threefold repetition without a search, even across blocks', async () => {
    const game = parseGame('1. e4 e5 2. Nf3 Nf6 3. Ng1 Ng8 4. Nf3 Nf6 5. Ng1 Ng8 1/2-1/2');
    const { options, engines } = setup();
    const result = await runReviewBatch(game, DEFAULT_SETTINGS, { ...options, positions: game.fens.map(() => null) });
    expect(result.at(-1)?.terminal).toBe('draw');
    expect(engines.flatMap(e => e.calls)).toHaveLength(game.fens.length - 1);
  });

  it('reclaims the preview slot and keeps its quick pass out of the final results', async () => {
    const { options, engines } = setup();
    const onPreview = vi.fn();
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const factory = () => {
      const engine = options.factory();
      const analyze = engine.analyze;
      const primary = engines.length === 1;
      engine.analyze = async (fen, opts) => {
        if (primary) await gate;
        else if (opts?.depth === DEFAULT_SETTINGS.depth) release();
        return analyze(fen, opts);
      };
      return engine;
    };
    const result = await runReviewBatch(GAME, DEFAULT_SETTINGS, { ...options, workerLimit: 2, factory, onPreview });
    expect(engines).toHaveLength(2);
    expect(engines[1].newGames).toBe(1);
    expect(engines[1].calls.length).toBeGreaterThan(GAME.fens.length);
    expect(onPreview).toHaveBeenCalledTimes(1);
    const [quick, config] = onPreview.mock.calls[0];
    expect(config).toEqual({ ...DEFAULT_SETTINGS, depth: 10 });
    expect(quick).toHaveLength(GAME.fens.length);
    expect(quick.some((p: PositionEval) => p.depth === 10)).toBe(true);
    expect(result.every(p => p.depth === 14)).toBe(true);
    expect(engines.every(e => e.disposed)).toBe(true);
  });

  it('does not wait on a preview that is still starting when the full analysis finishes', async () => {
    const { options, engines } = setup();
    const factory = () => {
      const engine = options.factory();
      if (engines.length === 3) engine.ready = () => new Promise(() => {});
      return engine;
    };
    const onPreview = vi.fn();
    const result = await runReviewBatch(GAME, DEFAULT_SETTINGS, { ...options, factory, onPreview });
    expect(result).toHaveLength(GAME.fens.length);
    expect(onPreview).not.toHaveBeenCalled();
    expect(engines.every(e => e.disposed)).toBe(true);
  });

  it('can finish when the preview and an extra worker cannot boot', async () => {
    const { options, engines } = setup();
    const factory = () => {
      const engine = options.factory();
      if (engines.length > 1) engine.ready = async () => { throw new Error('No memory'); };
      return engine;
    };
    const onPreview = vi.fn();
    const result = await runReviewBatch(GAME, DEFAULT_SETTINGS, { ...options, factory, onPreview });
    expect(result).toHaveLength(GAME.fens.length);
    expect(onPreview).not.toHaveBeenCalled();
    expect(engines.every(e => e.disposed)).toBe(true);
  });

  it('disposes the whole pool and ignores completions after abort', async () => {
    const { options, ctrl, engines } = setup();
    const onPreview = vi.fn();
    options.onProgress.mockImplementation((done) => { if (done === 2) ctrl.abort(); });
    await expect(runReviewBatch(GAME, DEFAULT_SETTINGS, { ...options, onPreview })).rejects.toMatchObject({ name: 'AbortError' });
    expect(engines.every(e => e.disposed)).toBe(true);
    expect(options.positions.filter(Boolean)).toHaveLength(2);
    expect(onPreview).not.toHaveBeenCalled();
  });

  it('skips the quick pass on constrained devices and for balanced reviews', async () => {
    for (const [depth, workerLimit] of [[14, 1], [12, 3], [10, 3]]) {
      const { options, engines } = setup();
      const onPreview = vi.fn();
      await runReviewBatch(GAME, { ...DEFAULT_SETTINGS, depth }, { ...options, workerLimit, onPreview });
      expect(engines).toHaveLength(workerLimit);
      expect(onPreview).not.toHaveBeenCalled();
    }
  });
});
