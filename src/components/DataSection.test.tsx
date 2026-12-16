import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ComponentProps } from 'react';
import { ConfirmHost } from './ui/index.ts';
import { setLocale } from '../i18n/index.ts';
import { parseBackup } from '../lib/backup.ts';
import { saveGame } from '../lib/games.ts';
import { DataSection } from './DataSection.tsx';

const download = vi.hoisted(() => ({ calls: [] as { fileName: string; text: string; type: string }[] }));
vi.mock('../lib/download.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/download.ts')>()),
  downloadText: (fileName: string, text: string, type: string) => download.calls.push({ fileName, text, type }),
}));

function file(text: string) {
  return new File([text], 'backup.json', { type: 'application/json' });
}

function choose(text: string) {
  fireEvent.change(screen.getByTestId('backup-file'), { target: { files: [file(text)] } });
}

function renderSection(props: ComponentProps<typeof DataSection>) {
  return render(
    <>
      <DataSection {...props} />
      <ConfirmHost />
    </>,
  );
}

beforeEach(() => {
  localStorage.clear();
  download.calls = [];
  saveGame({ pgn: '1. e4 e5 *', white: 'Você', black: 'Stockfish nível 3', result: '*', playerColor: 'white', source: 'bot', playedAt: null });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('DataSection', () => {
  it('exports the backup and the games', () => {
    render(<DataSection gameCount={1} onImported={() => {}} />);
    // The section lives only in the data dialog, which carries the title.
    expect(screen.queryByText('Seus dados')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Exportar backup' }));
    expect(download.calls[0].fileName).toMatch(/^zugzwang-backup-\d{4}-\d{2}-\d{2}\.json$/);
    const parsed = parseBackup(download.calls[0].text);
    expect(parsed.ok && Object.keys(parsed.backup.data)).toContain('zugzwang:games');
    expect(screen.getByRole('status')).toHaveTextContent('Backup exportado.');
    expect(screen.getByRole('status')).toHaveClass('bg-success-soft');

    fireEvent.click(screen.getByRole('button', { name: 'Exportar partidas (PGN)' }));
    expect(download.calls[1].fileName).toMatch(/^zugzwang-games-.*\.pgn$/);
    expect(download.calls[1].text).toContain('1. e4 e5 *');
    expect(screen.getByRole('status')).toHaveTextContent('1 partida exportada.');
  });

  it('disables the PGN export without games', () => {
    render(<DataSection gameCount={0} onImported={() => {}} />);
    expect(screen.getByRole('button', { name: 'Exportar partidas (PGN)' })).toBeDisabled();
  });

  it('imports a backup after confirmation, then reloads', async () => {
    const onImported = vi.fn();
    renderSection({ gameCount: 1, onImported });
    choose(JSON.stringify({ app: 'zugzwang', version: 1, exportedAt: '2026-12-12T15:30:00.000Z', data: { 'zugzwang:games': '[]' } }));
    const dialog = await screen.findByRole('dialog', { name: 'Importar backup' });
    expect(dialog).toHaveTextContent(/Substituir todos os dados do Zugzwang .*\(0 partidas\)\?/);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Substituir' }));
    await waitFor(() => expect(onImported).toHaveBeenCalledTimes(1));
    expect(localStorage.getItem('zugzwang:games')).toBe('[]');
  });

  it('keeps the data when the user cancels, and gives focus back to the import button', async () => {
    const onImported = vi.fn();
    renderSection({ gameCount: 1, onImported });
    const before = localStorage.getItem('zugzwang:games');
    const opener = screen.getByRole('button', { name: 'Importar backup' });
    opener.focus();
    choose(JSON.stringify({ app: 'zugzwang', version: 1, exportedAt: '', data: {} }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(onImported).not.toHaveBeenCalled();
    expect(localStorage.getItem('zugzwang:games')).toBe(before);
    expect(opener).toBeEnabled();
    expect(opener).toHaveFocus();
  });

  it('explains why a file is rejected, in the current language, without asking', async () => {
    renderSection({ gameCount: 1, onImported: () => {} });
    choose('{"app":"something-else","version":1,"data":{}}');
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Este arquivo não é um backup do Zugzwang.');
    expect(alert).toHaveClass('bg-danger-soft');

    act(() => setLocale('en'));
    choose('definitely not json');
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('This file is not a valid backup: its content is not JSON.'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: 'Import backup' })).toBeInTheDocument();
  });
});
