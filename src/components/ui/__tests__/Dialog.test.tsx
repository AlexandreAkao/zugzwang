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

  describe.each(['center', 'sheet'] as const)('keeps Tab inside the %s dialog', (variant) => {
    function renderDialog(footer = <><button>Cancelar</button><button>Salvar</button></>, children = <input aria-label="Nome" />) {
      render(
        <>
          <button>Fora</button>
          <Dialog open onClose={() => {}} title="T" variant={variant} footer={footer}>
            {children}
          </Dialog>
        </>,
      );
      return { close: screen.getByRole('button', { name: 'Fechar' }), dialog: screen.getByRole('dialog') };
    }
    /** `true` when the browser would move focus itself, as `fireEvent` reports for an event left alone. */
    function tab(shiftKey = false) {
      return fireEvent.keyDown(document.activeElement!, { key: 'Tab', shiftKey });
    }

    it('wraps Tab from the last control to the first', () => {
      const { close } = renderDialog();
      screen.getByRole('button', { name: 'Salvar' }).focus();
      expect(tab()).toBe(false);
      expect(close).toHaveFocus();
    });

    it('wraps Shift+Tab from the first control to the last', () => {
      const { close } = renderDialog();
      close.focus();
      expect(tab(true)).toBe(false);
      expect(screen.getByRole('button', { name: 'Salvar' })).toHaveFocus();
    });

    it('leaves Tab between inner controls to the browser', () => {
      renderDialog();
      const name = screen.getByRole('textbox', { name: 'Nome' });
      name.focus();
      expect(tab()).toBe(true);
      expect(tab(true)).toBe(true);
      expect(name).toHaveFocus();
    });

    it('sends Shift+Tab from the dialog itself to the last control', () => {
      const { dialog } = renderDialog();
      dialog.tabIndex = -1;
      dialog.focus();
      expect(tab(true)).toBe(false);
      expect(screen.getByRole('button', { name: 'Salvar' })).toHaveFocus();
    });

    it('skips disabled, unreachable and unchecked controls at the ends', () => {
      const { close } = renderDialog(
        <>
          <button>Cancelar</button>
          <button disabled>Salvar</button>
          <button tabIndex={-1}>Ajuda</button>
          <div inert><button>Travado</button></div>
        </>,
      );
      screen.getByRole('button', { name: 'Cancelar' }).focus();
      expect(tab()).toBe(false);
      expect(close).toHaveFocus();
      expect(tab(true)).toBe(false);
      expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus();
    });

    it('treats the checked radio of a last native group as the last stop', () => {
      // The unchecked radio comes last in the document, so only the group rule can skip it.
      const { close } = renderDialog(
        <fieldset aria-label="Lado">
          <input type="radio" name="lado" aria-label="Brancas" defaultChecked />
          <input type="radio" name="lado" aria-label="Pretas" />
        </fieldset>,
      );
      screen.getByRole('radio', { name: 'Brancas' }).focus();
      expect(tab()).toBe(false);
      expect(close).toHaveFocus();
      expect(tab(true)).toBe(false);
      expect(screen.getByRole('radio', { name: 'Brancas' })).toHaveFocus();
      expect(screen.getByRole('radio', { name: 'Pretas' })).not.toHaveFocus();
    });

    it('skips a last control hidden with visibility at the wrap', () => {
      // jsdom has no checkVisibility; this one honours only what the browser's would.
      const checkVisibility = vi.fn(function (this: HTMLElement, options?: CheckVisibilityOptions) {
        return !(options?.visibilityProperty && this.style.visibility === 'hidden');
      });
      Object.defineProperty(HTMLElement.prototype, 'checkVisibility', { configurable: true, value: checkVisibility });
      try {
        const { close } = renderDialog(
          <>
            <button>Cancelar</button>
            <button style={{ visibility: 'hidden' }}>Salvar</button>
          </>,
        );
        screen.getByRole('button', { name: 'Cancelar' }).focus();
        expect(tab()).toBe(false);
        expect(close).toHaveFocus();
        expect(tab(true)).toBe(false);
        expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus();
      } finally {
        delete (HTMLElement.prototype as { checkVisibility?: unknown }).checkVisibility;
      }
    });

    it('lets content that handles Tab itself keep it', () => {
      const ownTab = (e: { key: string; preventDefault: () => void }) => {
        if (e.key === 'Tab') e.preventDefault();
      };
      renderDialog(<button onKeyDown={ownTab}>Salvar</button>);
      const save = screen.getByRole('button', { name: 'Salvar' });
      save.focus();
      expect(tab()).toBe(false);
      expect(save).toHaveFocus();
    });
  });
});
