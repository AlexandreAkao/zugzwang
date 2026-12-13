import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dismissToast, toast, ToastHost } from '../index.ts';

beforeEach(() => {
  vi.useFakeTimers();
});
// After-hooks run in reverse order: the host unmounts first, then any stray toast is dismissed.
afterEach(() => {
  dismissToast();
  vi.useRealTimers();
});
afterEach(cleanup);

describe('toast + ToastHost', () => {
  it('shows one toast at a time and dismisses it after 4 seconds', () => {
    render(<ToastHost />);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    act(() => toast('FEN copiado'));
    expect(screen.getByRole('status')).toHaveTextContent('FEN copiado');
    act(() => vi.advanceTimersByTime(1000));
    act(() => toast('PGN copiado', 'info'));
    expect(vi.getTimerCount()).toBe(1);
    expect(screen.getByRole('status')).toHaveTextContent('PGN copiado');
    expect(screen.queryByText('FEN copiado')).toBeNull();
    act(() => vi.advanceTimersByTime(3999));
    expect(screen.getByRole('status')).toHaveTextContent('PGN copiado');
    act(() => vi.advanceTimersByTime(1));
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('the close button dismisses immediately', () => {
    render(<ToastHost />);
    act(() => toast('Exportado'));
    fireEvent.click(screen.getByRole('button', { name: 'Dispensar' }));
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('unmounting clears the timer', () => {
    const { unmount } = render(<ToastHost />);
    act(() => toast('x'));
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
