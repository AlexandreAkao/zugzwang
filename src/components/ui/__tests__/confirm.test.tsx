import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ConfirmHost, requestConfirm, settleConfirm } from '../index.ts';

// After-hooks run in reverse order: the host unmounts first, then any stray request is settled.
afterEach(() => settleConfirm(false));
afterEach(cleanup);

describe('requestConfirm + ConfirmHost', () => {
  it('resolves true on confirm and false on cancel, with the given labels', async () => {
    render(<ConfirmHost />);
    const p = requestConfirm({ title: 'Excluir partida', description: 'Excluir esta partida e sua análise?', confirmLabel: 'Excluir', tone: 'danger' });
    expect(await screen.findByRole('dialog', { name: 'Excluir partida' })).toHaveTextContent('Excluir esta partida e sua análise?');
    fireEvent.click(screen.getByRole('button', { name: 'Excluir' }));
    await expect(p).resolves.toBe(true);
    const q = requestConfirm({ title: 'Desistir' });
    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar' }));
    await expect(q).resolves.toBe(false);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('a second request settles the first one with false', async () => {
    render(<ConfirmHost />);
    const first = requestConfirm({ title: 'Um' });
    const second = requestConfirm({ title: 'Dois' });
    await expect(first).resolves.toBe(false);
    expect(await screen.findByRole('dialog', { name: 'Dois' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    await expect(second).resolves.toBe(true);
  });

  it('closing the dialog resolves false', async () => {
    render(<ConfirmHost />);
    const p = requestConfirm({ title: 'Sair' });
    fireEvent(await screen.findByRole('dialog', { name: 'Sair' }), new Event('cancel', { cancelable: true }));
    await expect(p).resolves.toBe(false);
  });

  it('unmounting the host resolves the pending request with false', async () => {
    const { unmount } = render(<ConfirmHost />);
    const p = requestConfirm({ title: 'Sair' });
    await screen.findByRole('dialog', { name: 'Sair' });
    unmount();
    await expect(p).resolves.toBe(false);
  });

  it.each([undefined, 'default'] as const)('focuses confirm for tone %s', async (tone) => {
    render(<ConfirmHost />);
    void requestConfirm({ title: 'Sair', tone });
    expect(await screen.findByRole('button', { name: 'Confirmar' })).toHaveFocus();
  });

  it('focuses cancel for destructive actions', async () => {
    render(<ConfirmHost />);
    void requestConfirm({ title: 'Excluir partida', tone: 'danger', cancelLabel: 'Manter' });
    expect(await screen.findByRole('button', { name: 'Manter' })).toHaveFocus();
  });

  it('moves focus to cancel if a destructive request replaces a normal one', async () => {
    render(<ConfirmHost />);
    void requestConfirm({ title: 'Sair' });
    expect(await screen.findByRole('button', { name: 'Confirmar' })).toHaveFocus();
    void requestConfirm({ title: 'Excluir', tone: 'danger' });
    await screen.findByRole('dialog', { name: 'Excluir' });
    expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus();
  });
});
