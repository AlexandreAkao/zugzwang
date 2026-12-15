import { afterEach, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';
import { dismissToast, getToast } from './components/ui/toast.ts';
import { saveJSON } from './lib/storage.ts';
import { QuotaStorage } from './test/quotaStorage.ts';

vi.mock('react-dom/client', () => ({ createRoot: vi.fn(() => ({ render: vi.fn() })) }));

it('logs caught and uncaught errors with their component stack', async () => {
  await import('./main.tsx');
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    const options = vi.mocked(createRoot).mock.calls[0][1];
    const error = new Error('Oops');
    const componentStack = 'at Broken';
    options?.onCaughtError?.(error, { componentStack });
    options?.onUncaughtError?.(error, { componentStack });
    expect(log).toHaveBeenCalledTimes(2);
    expect(log).toHaveBeenCalledWith(error, componentStack);
  } finally {
    log.mockRestore();
  }
});

afterEach(() => {
  vi.unstubAllGlobals();
  dismissToast();
  sessionStorage.clear();
});

it('reclaims space before the review route loads and notifies only once per tab session', async () => {
  await import('./main.tsx');
  const store = new QuotaStorage();
  vi.stubGlobal('localStorage', store);
  for (const id of ['a', 'b']) {
    saveJSON('review:analysis:' + id, { version: 1, analyzedAt: '2025-01-01', positions: [] });
  }
  store.quota = store.used;
  saveJSON('tactics:stats', { solved: 1 });
  expect(getToast()).toMatchObject({ tone: 'info', message: expect.stringMatching(/análises mais antigas.*liberar espaço.*partidas.*salvas/i) });
  dismissToast();
  store.quota = store.used;
  expect(saveJSON('review:drills', {})).toBe(true);
  expect(store.getItem('zugzwang:review:analysis:b')).toBeNull();
  expect(getToast()).toBeNull();
});
