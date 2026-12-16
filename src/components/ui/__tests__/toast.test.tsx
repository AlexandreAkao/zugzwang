import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { Dialog, dismissToast, toast, ToastHost } from '../index.ts';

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

  it('a toast fired while a dialog is open renders inside the dialog in a live region', () => {
    function Page() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Abrir
          </button>
          <Dialog open={open} onClose={() => setOpen(false)} title="Seus dados">
            corpo
          </Dialog>
          <ToastHost />
        </>
      );
    }
    render(<Page />);
    const host = screen.getByRole('status');

    fireEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    const dialog = document.querySelector('dialog[open]')!;
    // The dialog's region is there, empty, before anything is said in it.
    const region = dialog.querySelector('[aria-live="polite"]')!;
    expect(region).toBeEmptyDOMElement();

    act(() => toast('Backup exportado'));
    expect(region).toHaveTextContent('Backup exportado');
    expect(dialog).toContainElement(screen.getByText('Backup exportado'));
    expect(host).toBeEmptyDOMElement();

    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(document.querySelector('dialog[open]')).toBeNull();
    // The toast follows the top dialog: once it closes, the shell's host shows it again.
    expect(host).toHaveTextContent('Backup exportado');
    act(() => toast('Importado'));
    expect(host).toHaveTextContent('Importado');
    expect(region).toBeEmptyDOMElement();
  });

  it("a dialog's toast stays inside the dialog's keyboard handling", () => {
    const onWindowKey = vi.fn();
    window.addEventListener('keydown', onWindowKey);
    try {
      render(
        <>
          <Dialog open onClose={() => {}} title="Seus dados" footer={<button type="button">Pronto</button>}>
            <button type="button">Exportar</button>
          </Dialog>
          <ToastHost />
        </>,
      );
      act(() => toast('Backup exportado'));
      const dismiss = screen.getByRole('button', { name: 'Dispensar' });
      expect(document.querySelector('dialog[open]')).toContainElement(dismiss);

      // The region comes first in the dialog, so its button is the first stop: Shift+Tab wraps to the last.
      dismiss.focus();
      fireEvent.keyDown(dismiss, { key: 'Tab', shiftKey: true });
      expect(screen.getByRole('button', { name: 'Pronto' })).toHaveFocus();
      // Keys on the toast stay in the modal, away from the page shortcuts behind it.
      fireEvent.keyDown(dismiss, { key: 'ArrowLeft' });
      expect(onWindowKey).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener('keydown', onWindowKey);
    }
  });
});
