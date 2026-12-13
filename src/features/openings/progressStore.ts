import { useCallback, useEffect, useState } from 'react';
import { loadJSON, saveJSON, STORAGE_PREFIX } from '../../lib/storage.ts';
import { reviewLine, toISODate, type LineProgress, type ProgressMap } from './model/srs.ts';
import type { TrainingSelection } from './model/training.ts';

export const PROGRESS_KEY = 'openings:progress';
/** Storage key prefix of the per-course training selection (`openings:selection:<courseId>`). */
export const SELECTION_KEY_PREFIX = 'openings:selection:';
const selectionKey = (openingId: string) => `${SELECTION_KEY_PREFIX}${openingId}`;
const CHANGE_EVENT = 'zugzwang:openings-progress';

export function todayISO(now: Date = new Date()): string {
  return toISODate(now);
}

export function loadProgress(): ProgressMap {
  const raw = loadJSON<unknown>(PROGRESS_KEY, {});
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as ProgressMap) : {};
}

function notify() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** Records a completed run of a line and returns its new schedule. */
export function recordLineResult(lineId: string, mistakes: number, now: Date = new Date()): LineProgress {
  const progress = loadProgress();
  const next = reviewLine(progress[lineId], mistakes, todayISO(now));
  saveJSON(PROGRESS_KEY, { ...progress, [lineId]: next });
  notify();
  return next;
}

export function resetLines(lineIds: readonly string[]): void {
  const progress = { ...loadProgress() };
  for (const id of lineIds) delete progress[id];
  saveJSON(PROGRESS_KEY, progress);
  notify();
}

export function loadSelection(openingId: string): TrainingSelection | null {
  return loadJSON<TrainingSelection | null>(selectionKey(openingId), null);
}

export function saveSelection(openingId: string, selection: TrainingSelection): void {
  saveJSON(selectionKey(openingId), selection);
}

/** Live view of the stored progress (updates after recordLineResult/resetLines and across tabs). */
export function useProgress(): ProgressMap {
  const [progress, setProgress] = useState<ProgressMap>(loadProgress);
  const refresh = useCallback(() => setProgress(loadProgress()), []);
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === STORAGE_PREFIX + PROGRESS_KEY) refresh();
    };
    window.addEventListener(CHANGE_EVENT, refresh);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(CHANGE_EVENT, refresh);
      window.removeEventListener('storage', onStorage);
    };
  }, [refresh]);
  return progress;
}
