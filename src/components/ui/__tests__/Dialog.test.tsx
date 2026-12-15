import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Dialog, SegmentedControl } from '../index.ts';

afterEach(cleanup);

describe('Dialog', () => {
  it('renders the title as the dialog name and closes on the close button, Esc and backdrop', () => {
    const onClose = vi.fn();
    render(<Dialog open onClose={onClose} title="Seus dados">corpo</Dialog>);
    const dialog = screen.getByRole('dialog', { name: 'Seus dados' });
    expect(dialog).toHaveAttribute('open');
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    fireEvent(dialog, new Event('cancel', { cancelable: true }));
    fireEvent.click(dialog);
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('does not render its content while closed', () => {
    render(<Dialog open={false} onClose={() => {}} title="Oculto">segredo</Dialog>);
    expect(screen.queryByText('segredo')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('describes itself with the description and ignores clicks on its content', () => {
    const onClose = vi.fn();
    render(
      <Dialog open onClose={onClose} title="Título" description="Explicação" footer={<button>Ok</button>}>
        corpo
      </Dialog>,
    );
    expect(screen.getByRole('dialog')).toHaveAccessibleDescription('Explicação');
    fireEvent.click(screen.getByText('corpo'));
    fireEvent.click(screen.getByRole('button', { name: 'Ok' }));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('forwards a close made by the browser, but not one it made itself', () => {
    const onClose = vi.fn();
    const { rerender } = render(<Dialog open onClose={onClose} title="T">corpo</Dialog>);
    const dialog = screen.getByRole<HTMLDialogElement>('dialog');
    rerender(<Dialog open={false} onClose={onClose} title="T">corpo</Dialog>);
    expect(dialog).not.toHaveAttribute('open');
    expect(onClose).not.toHaveBeenCalled();
    rerender(<Dialog open onClose={onClose} title="T">corpo</Dialog>);
    dialog.close();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('ignores a late close event that arrives after it was shown again', () => {
    const onClose = vi.fn();
    render(<Dialog open onClose={onClose} title="T">corpo</Dialog>);
    // Browsers queue `close`, so it can fire once the dialog is already open again.
    fireEvent(screen.getByRole('dialog'), new Event('close'));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('stays open under StrictMode, where the effect runs twice', () => {
    const onClose = vi.fn();
    render(
      <StrictMode>
        <Dialog open onClose={onClose} title="T">corpo</Dialog>
      </StrictMode>,
    );
    expect(screen.getByRole('dialog')).toHaveAttribute('open');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('ignores cancel events bubbling up from its content, such as a dismissed file picker', () => {
    const onClose = vi.fn();
    render(
      <Dialog open onClose={onClose} title="T">
        <input type="file" aria-label="Arquivo" />
      </Dialog>,
    );
    fireEvent(screen.getByLabelText('Arquivo'), new Event('cancel', { bubbles: true }));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('keeps keys pressed inside it from reaching window listeners, after its content handled them', () => {
    const onWindowKey = vi.fn();
    const onChange = vi.fn();
    window.addEventListener('keydown', onWindowKey);
    try {
      render(
        <>
          <button>Fora</button>
          <Dialog open onClose={() => {}} title="T">
            <button>Dentro</button>
            <SegmentedControl aria-label="Lado" value="white" onChange={onChange} options={[{ value: 'white', label: 'Brancas' }, { value: 'black', label: 'Pretas' }]} />
          </Dialog>
        </>,
      );
      fireEvent.keyDown(screen.getByRole('button', { name: 'Dentro' }), { key: 'ArrowLeft' });
      fireEvent.keyDown(screen.getByRole('radio', { name: 'Brancas' }), { key: 'ArrowRight' });
      expect(onChange).toHaveBeenCalledWith('black');
      expect(onWindowKey).not.toHaveBeenCalled();
      fireEvent.keyDown(screen.getByRole('button', { name: 'Fora', hidden: true }), { key: 'ArrowLeft' });
      expect(onWindowKey).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener('keydown', onWindowKey);
    }
  });

  it('focuses the [data-autofocus] element once shown and returns focus to the opener', () => {
    const ui = (open: boolean) => (
      <>
        <button>Abrir</button>
        <Dialog open={open} onClose={() => {}} title="T">
          <button data-autofocus>Alvo</button>
        </Dialog>
      </>
    );
    const { rerender } = render(ui(false));
    const opener = screen.getByRole('button', { name: 'Abrir' });
    opener.focus();
    rerender(ui(true));
    expect(screen.getByRole('button', { name: 'Alvo' })).toHaveFocus();
    rerender(ui(false));
    expect(opener).toHaveFocus();
  });

  it('returns focus to the opener when unmounted while open', () => {
    const ui = (mounted: boolean) => (
      <>
        <button>Abrir</button>
        {mounted && (
          <Dialog open onClose={() => {}} title="T">
            <button data-autofocus>Alvo</button>
          </Dialog>
        )}
      </>
    );
    const { rerender } = render(ui(false));
    const opener = screen.getByRole('button', { name: 'Abrir' });
    opener.focus();
    rerender(ui(true));
    rerender(ui(false));
    expect(opener).toHaveFocus();
  });

  it('leaves focus alone when unmounted after it was closed', () => {
    const ui = (mounted: boolean, open: boolean) => (
      <>
        <button>Abrir</button>
        <button>Outro</button>
        {mounted && (
          <Dialog open={open} onClose={() => {}} title="T">
            corpo
          </Dialog>
        )}
      </>
    );
    const { rerender } = render(ui(true, false));
    screen.getByRole('button', { name: 'Abrir' }).focus();
    rerender(ui(true, true));
    rerender(ui(true, false));
    const other = screen.getByRole('button', { name: 'Outro' });
    other.focus();
    rerender(ui(false, false));
    expect(other).toHaveFocus();
  });
});
