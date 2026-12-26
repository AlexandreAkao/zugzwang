import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getGame, updateGame, type StoredGame } from '../../lib/games.ts';
import { buildGameReview, hashPgn } from './analyze.ts';
import { openingOfPgn, type ParsedGame } from './pgn.ts';
import { runReviewBatch } from './reviewBatch.ts';
import { loadDraft, loadReview, sameSettings, saveDraft, saveReview, syncIndexEntry, type ReviewDraft } from './store.ts';
import type { GameReview, PositionEval, ReviewSettings } from './types.ts';
import { useBook } from './useBook.ts';

export type RunStatus = 'idle' | 'running' | 'done' | 'cancelled' | 'error';

/** Whether the analysis strip shows: always, except on a saved review opened with nothing to report. */
export function analysisStripShown({ status, progress, storageWarning }: {
  status: RunStatus;
  progress: { total: number };
  storageWarning: boolean;
}): boolean {
  return !(status === 'done' && progress.total === 0 && !storageWarning);
}

interface ActiveRun {
  ctrl: AbortController;
  draft: ReviewDraft;
  flush: () => void;
}

/**
 * The view is keyed by game id. Only a completed, full-depth review enters the index. When that
 * review finds the opening of a game saved without one, it stores it and passes it to `onOpening`.
 */
export function useReviewRunner(
  game: StoredGame,
  parsed: ParsedGame | null,
  settings: ReviewSettings,
  onOpening?: (opening: string) => void,
) {
  const [built, setReview] = useState<GameReview | null>(() => loadReview(game));
  const [preview, setPreview] = useState<GameReview | null>(null);
  const [draft, setDraft] = useState(() => parsed && loadDraft(game, parsed.fens));
  const canResume = !!draft && sameSettings(draft.settings, settings);
  const [status, setStatus] = useState<RunStatus>(() => (built ? 'done' : 'idle'));
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [partial, setPartial] = useState<(PositionEval | null)[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [storageWarning, setStorageWarning] = useState(false);
  const run = useRef<ActiveRun | null>(null);
  const book = useBook();

  // When the lazy book loads, only re-index the saved review, never a preview.
  const review = useMemo(() => {
    if (!built || !book || built.withBook) return built;
    try {
      return buildGameReview(game.id, game.pgn, built.positions, built.settings, built.analyzedAt, { book });
    } catch {
      return built;
    }
  }, [built, book, game]);
  useEffect(() => {
    if (review && review !== built) syncIndexEntry(review);
  }, [review, built]);

  const stopRun = useCallback(() => {
    const current = run.current;
    if (!current) return;
    run.current = null;
    current.ctrl.abort();
    current.flush();
    setPreview(null);
    const positions = current.draft.positions;
    if (positions.some(Boolean)) setDraft(current.draft);
    setPartial(positions.slice());
  }, []);

  useEffect(() => {
    const flush = () => run.current?.flush();
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      if (!run.current) return;
      stopRun();
      // React StrictMode replays mount effects. Allow its second auto-start.
      setStatus('idle');
    };
  }, [stopRun]);

  const start = useCallback(() => {
    if (!parsed) return;
    stopRun();
    const total = parsed.fens.length;
    const positions: (PositionEval | null)[] = canResume ? draft.positions.slice() : Array(total).fill(null);
    const batch: ReviewDraft = { version: 1, pgnHash: hashPgn(game.pgn), settings, positions };
    let lastSave = performance.now();
    let lastPaint = -Infinity;
    let dirty = false;
    const current: ActiveRun = {
      ctrl: new AbortController(),
      draft: batch,
      flush() {
        if (!dirty) return;
        saveDraft(game.id, batch);
        lastSave = performance.now();
        dirty = false;
      },
    };
    run.current = current;
    setStatus('running');
    setError(null);
    setStorageWarning(false);

    runReviewBatch(parsed, settings, {
      positions,
      signal: current.ctrl.signal,
      onProgress(done) {
        if (run.current !== current) return;
        const now = performance.now();
        dirty = done > 0;
        if (now - lastSave >= 1000 && done < total) current.flush();
        // Several workers can finish positions in the same frame.
        if (now - lastPaint < 80 && done < total) return;
        lastPaint = now;
        setProgress({ done, total });
        if (!built) setPartial(positions.slice());
      },
      // During re-analysis the last full review remains usable until its replacement is ready.
      onPreview: built ? undefined : (quick, options) => {
        if (run.current !== current) return;
        setPreview(buildGameReview(game.id, game.pgn, quick, options, new Date().toISOString()));
      },
    })
      .then((complete) => {
        if (run.current !== current) return;
        const { review: result, stored } = saveReview(game, {
          ...batch, gameId: game.id, analyzedAt: new Date().toISOString(), positions: complete,
        });
        run.current = null;
        setDraft(null);
        setPartial([]);
        setPreview(null);
        // A game deleted meanwhile is not stored either, but not for lack of space.
        setStorageWarning(!stored && !!getGame(game.id));
        setReview(result);
        setStatus('done');
        if (!game.opening) {
          const opening = openingOfPgn(game.pgn);
          if (opening && updateGame(game.id, { opening })) onOpening?.(opening);
        }
      })
      .catch((e: unknown) => {
        if (run.current !== current) return;
        stopRun();
        setError(e instanceof Error ? e.message : String(e));
        setStatus('error');
      });
  }, [built, canResume, draft, game, parsed, settings, stopRun, onOpening]);

  const cancel = useCallback(() => {
    stopRun();
    setStatus((s) => (s === 'running' ? 'cancelled' : s));
  }, [stopRun]);

  return {
    review: preview ?? review, isPreview: !!preview, canResume,
    status, progress, partial, error, storageWarning, start, cancel,
  };
}
