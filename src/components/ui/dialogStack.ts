/**
 * The open `Dialog`s, the last opened on top. A modal dialog sits in the top layer and makes the
 * rest of the page inert, so `ToastHost` reads the top one and says its toast inside it.
 */

let stack: HTMLDialogElement[] = [];
const listeners = new Set<() => void>();

function emit(): void {
  for (const fn of [...listeners]) fn();
}

export function pushDialog(el: HTMLDialogElement): void {
  stack = [...stack.filter((d) => d !== el), el];
  emit();
}

export function popDialog(el: HTMLDialogElement): void {
  if (!stack.includes(el)) return;
  stack = stack.filter((d) => d !== el);
  emit();
}

export function topDialog(): HTMLDialogElement | null {
  return stack[stack.length - 1] ?? null;
}

/** Subscribe to dialogs opening and closing; returns an unsubscribe function. */
export function subscribeDialogs(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

