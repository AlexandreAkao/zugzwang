/**
 * Confirmation store: `requestConfirm` replaces the browser's native prompt, and `ConfirmHost` renders the
 * pending request. One request at a time; a replaced or dismissed one resolves `false`.
 */
import { useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';

export interface ConfirmOptions {
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'default' | 'danger';
}

export interface ConfirmRequest extends ConfirmOptions {
  id: number;
  resolve: (ok: boolean) => void;
}

let current: ConfirmRequest | null = null;
let lastId = 0;
const listeners = new Set<() => void>();

function emit(): void {
  for (const fn of [...listeners]) fn();
}

export function requestConfirm(options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    current?.resolve(false);
    current = { ...options, id: ++lastId, resolve };
    emit();
  });
}

/** Answers the pending request, if there is one. */
export function settleConfirm(ok: boolean): void {
  const request = current;
  if (!request) return;
  current = null;
  request.resolve(ok);
  emit();
}

export function getConfirmRequest(): ConfirmRequest | null {
  return current;
}

/** Subscribe to request changes; returns an unsubscribe function. */
export function subscribeConfirm(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** React hook: the pending request; re-renders on change. */
export function useConfirmRequest(): ConfirmRequest | null {
  return useSyncExternalStore(subscribeConfirm, getConfirmRequest, getConfirmRequest);
}
