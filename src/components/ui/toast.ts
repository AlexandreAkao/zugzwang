/**
 * Toast store for short confirmations (errors stay inline in `FeedbackBox`): `toast` replaces the
 * current one, and `ToastHost` renders it and dismisses it after `TOAST_DURATION_MS`.
 */
import { useSyncExternalStore } from 'react';

export type ToastTone = 'success' | 'info' | 'danger';

export interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

export const TOAST_DURATION_MS = 4000;

let current: ToastItem | null = null;
let lastId = 0;
const listeners = new Set<() => void>();

function emit(): void {
  for (const fn of [...listeners]) fn();
}

export function toast(message: string, tone: ToastTone = 'success'): void {
  current = { id: ++lastId, message, tone };
  emit();
}

export function dismissToast(): void {
  if (!current) return;
  current = null;
  emit();
}

export function getToast(): ToastItem | null {
  return current;
}

/** Subscribe to toast changes; returns an unsubscribe function. */
export function subscribeToast(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** React hook: the current toast; re-renders on change. */
export function useToast(): ToastItem | null {
  return useSyncExternalStore(subscribeToast, getToast, getToast);
}
