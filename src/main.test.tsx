import { expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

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
