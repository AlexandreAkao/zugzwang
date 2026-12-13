import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createEngine } from '../../engine/index.ts';
import type { ChessEngine } from '../../engine/types.ts';
import { updateGame, type StoredGame } from '../../lib/games.ts';
import { analyzePositions, buildGameReview, hashPgn } from './analyze.ts';
import { openingOfPgn, parseGame } from './pgn.ts';
import { loadReview, saveReview, syncIndexEntry } from './store.ts';
import type { GameReview, PositionEval, ReviewSettings, StoredAnalysis } from './types.ts';
import { useBook } from './useBook.ts';

export type RunStatus = 'idle' | 'running' | 'done' | 'cancelled' | 'error';

export interface ReviewRunner {
  review: GameReview | null;
  status: RunStatus;
  progress: { done: number; total: number };
  /** Positions analyzed so far in the current run (live eval graph). */
  partial: PositionEval[];
  error: string | null;
  storageWarning: boolean;
  start: (settings: ReviewSettings) => void;
  cancel: () => void;
}

/**
 * Runs the batch Stockfish analysis of a stored game with a dedicated engine
 * instance (disposed at the end / on unmount) and caches the result.
 */
export function useReviewRunner(game: StoredGame | undefined): ReviewRunner {
  const [built, setReview] = useState<GameReview | null>(() => (game ? loadReview(game) : null));
  const [status, setStatus] = useState<RunStatus>(() => (built ? 'done' : 'idle'));
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [partial, setPartial] = useState<PositionEval[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [storageWarning, setStorageWarning] = useState(false);
  const run = useRef<{ ctrl: AbortController; engine: ChessEngine } | null>(null);
  const book = useBook();

  // Book moves need the opening book (a lazy chunk): once it has loaded, re-derive
  // the classes of a review built without it from the same evaluations…
  const review = useMemo(() => {
    if (!built || !book || built.withBook || !game) return built;
    try {
      return buildGameReview(game.id, game.pgn, built.positions, built.settings, built.analyzedAt, { book });
    } catch {
      return built;
    }
  }, [built, book, game]);
  // …and keep its index entry (insights, drills) in sync.
  useEffect(() => {
    if (review && review !== built) syncIndexEntry(review);
  }, [review, built]);

  const stopRun = useCallback(() => {
    const r = run.current;
    run.current = null;
    if (r) {
      r.ctrl.abort();
      r.engine.dispose();
    }
  }, []);

  // On unmount, abort the active run and go back to 'idle'. Without the status
  // reset, React StrictMode's simulated unmount/remount (dev only) aborted the
  // auto-started run and left the UI stuck on "analisando posição 1… 0%".
  useEffect(
    () => () => {
      if (!run.current) return;
      stopRun();
      setStatus((s) => (s === 'running' ? 'idle' : s));
    },
    [stopRun],
  );

  const start = useCallback(
    (settings: ReviewSettings) => {
      if (!game) return;
      stopRun();
      let fens: string[];
      let moves: string[];
      try {
        const parsed = parseGame(game.pgn);
        fens = parsed.fens;
        moves = parsed.plies.map((p) => p.uci);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
        setStatus('error');
        return;
      }
      const ctrl = new AbortController();
      const engine = createEngine();
      const current = { ctrl, engine };
      run.current = current;
      setStatus('running');
      setError(null);
      setPartial([]);
      setProgress({ done: 0, total: fens.length });

      analyzePositions(fens, engine, settings, {
        signal: ctrl.signal,
        // The game history lets the engine (and the review) see repetitions.
        moves,
        onProgress: (p) => {
          if (run.current !== current) return;
          setProgress({ done: p.done, total: p.total });
          setPartial((prev) => [...prev, p.position]);
        },
      })
        .then((positions) => {
          if (run.current !== current) return;
          const analysis: StoredAnalysis = {
            version: 1,
            gameId: game.id,
            pgnHash: hashPgn(game.pgn),
            analyzedAt: new Date().toISOString(),
            settings,
            positions,
          };
          const { review: r, stored } = saveReview(game, analysis);
          if (!game.opening) {
            const opening = openingOfPgn(game.pgn);
            if (opening) updateGame(game.id, { opening });
          }
          setStorageWarning(!stored);
          setReview(r);
          setStatus('done');
        })
        .catch((e: unknown) => {
          if (run.current !== current) return;
          if (e instanceof Error && e.name === 'AbortError') {
            setStatus('cancelled');
          } else {
            setError(e instanceof Error ? e.message : String(e));
            setStatus('error');
          }
        })
        .finally(() => {
          if (run.current === current) {
            run.current = null;
            engine.dispose();
          }
        });
    },
    [game, stopRun],
  );

  const cancel = useCallback(() => {
    stopRun();
    setStatus((s) => (s === 'running' ? 'cancelled' : s));
  }, [stopRun]);

  return { review, status, progress, partial, error, storageWarning, start, cancel };
}
