import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { parseBackup } from '../lib/backup.ts';
import * as download from '../lib/download.ts';
import { saveGame } from '../lib/games.ts';
import { AppShell } from './AppShell.tsx';

beforeEach(() => {
  localStorage.clear();
  saveGame({ pgn: '1. e4 e5 *', white: 'A', black: 'B', result: '*', playerColor: null, source: 'pgn', playedAt: null });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function openDialog() {
  render(<MemoryRouter><AppShell /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Seus dados' }));
  return within(screen.getByRole('dialog', { name: 'Seus dados' }));
}

it('warns that clearing browser data erases progress', () => {
  const dialog = openDialog();
  expect(dialog.getByText(
    'Seu progresso fica só neste navegador: limpar os dados do navegador apaga tudo. Exporte um backup para guardar ou levar para outro computador.',
  )).toBeInTheDocument();
  expect(dialog.queryByText('Seus dados ficam apenas neste navegador.')).toBeNull();
});

it('downloads a backup and all games with feedback inside the data dialog', () => {
  const save = vi.spyOn(download, 'downloadText').mockImplementation(() => {});
  const dialog = openDialog();
  fireEvent.click(dialog.getByRole('button', { name: 'Exportar backup' }));
  const backup = parseBackup(save.mock.calls[0][1]);
  expect(backup.ok && backup.backup.data['zugzwang:games']).toContain('1. e4 e5');
  expect(dialog.getByRole('status')).toHaveTextContent('Backup exportado.');
  expect(dialog.getByRole('status')).toHaveClass('bg-success-soft');
  fireEvent.click(dialog.getByRole('button', { name: 'Exportar partidas (PGN)' }));
  expect(save.mock.calls[1][1]).toContain('1. e4 e5 *');
  expect(dialog.getByRole('status')).toHaveTextContent('1 partida exportada.');
});

it('asks before restoring and returns focus to the still-open data dialog on cancel', async () => {
  const dialog = openDialog();
  const opener = dialog.getByRole('button', { name: 'Importar backup' });
  opener.focus();
  fireEvent.click(opener);
  const text = JSON.stringify({ app: 'zugzwang', version: 1, exportedAt: '', data: {} });
  const file = new File([text], 'backup.json', { type: 'application/json' });
  fireEvent.change(dialog.getByTestId('backup-file'), { target: { files: [file] } });
  const confirm = await screen.findByRole('dialog', { name: 'Importar backup' });
  expect(confirm).toHaveTextContent('Substituir todos os dados');
  expect(within(confirm).getByRole('button', { name: 'Substituir' })).toBeEnabled();
  expect(within(confirm).getByRole('button', { name: 'Cancelar' })).toHaveFocus();
  fireEvent.click(within(confirm).getByRole('button', { name: 'Cancelar' }));
  expect(opener).toHaveFocus();
  expect(localStorage.getItem('zugzwang:games')).toContain('1. e4 e5');
});

it('still allows a raw backup when invalid game entries would break sorting', () => {
  localStorage.setItem('zugzwang:games', '[null,null]');
  const save = vi.spyOn(download, 'downloadText').mockImplementation(() => {});
  fireEvent.click(openDialog().getByRole('button', { name: 'Exportar backup' }));
  expect(save.mock.calls[0][1]).toContain('[null,null]');
});
