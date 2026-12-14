import { useRef, useState, type ChangeEvent } from 'react';
import { Button, Card, requestConfirm } from './ui.tsx';
import { formatDate, useLocale, useMessages } from '../i18n/index.ts';
import { cn } from '../lib/cn.ts';
import { gamesPgnFileName, importBackup } from '../lib/backup.ts';
import { downloadText, readTextFile } from '../lib/download.ts';
import { downloadBackup } from '../lib/downloadBackup.ts';
import { exportGamesPgn, listGames } from '../lib/games.ts';
import { shellMessages } from './messages.ts';

type Status = { tone: 'ok' | 'error'; text: string } | null;

function reloadPage() {
  window.location.reload();
}

/**
 * "Seus dados": backup export/import of every `zugzwang:*` key and a PGN export
 * of all saved games. After an import the page reloads so every store rereads storage.
 */
export function DataSection({ gameCount, inDialog, onImported = reloadPage }: {
  gameCount: number;
  inDialog?: boolean;
  onImported?: () => void;
}) {
  const m = useMessages(shellMessages).data;
  const locale = useLocale();
  const fileInput = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<Status>(null);
  const [busy, setBusy] = useState(false);

  function exportBackup() {
    try {
      downloadBackup();
      setStatus({ tone: 'ok', text: m.exported });
    } catch {
      setStatus({ tone: 'error', text: m.errors.export });
    }
  }

  function exportGames() {
    try {
      const games = listGames();
      downloadText(gamesPgnFileName(), exportGamesPgn(games), 'application/x-chess-pgn');
      setStatus({ tone: 'ok', text: m.exportedGames(games.length) });
    } catch {
      setStatus({ tone: 'error', text: m.errors.export });
    }
  }

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const file = input.files?.[0];
    input.value = ''; // so choosing the same file again fires another change
    if (!file) return;
    setStatus(null);
    let text: string;
    try {
      text = await readTextFile(file);
    } catch {
      setStatus({ tone: 'error', text: m.errors.read });
      return;
    }
    // Busy only once the user has confirmed: a disabled opener could not take focus back
    // when the confirm dialog closes.
    const outcome = await importBackup(text, async (summary) => {
      const date = summary.exportedAt
        ? formatDate(summary.exportedAt, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }, locale)
        : '';
      const ok = await requestConfirm({
        title: m.importBackup,
        description: m.confirmImport(summary.games, date),
        confirmLabel: m.confirmReplace,
        tone: 'danger',
      });
      if (ok) setBusy(true);
      return ok;
    });
    setBusy(false);
    if (outcome.status === 'imported') onImported();
    else if (outcome.status === 'error') setStatus({ tone: 'error', text: m.errors[outcome.error] });
  }

  const actions = (
    <>
      <div className={cn('mt-4 grid gap-4', inDialog ? 'md:grid-cols-3' : 'sm:grid-cols-3')}>
        <div>
          <Button variant="secondary" onClick={exportBackup} className="w-full">
            {m.exportBackup}
          </Button>
          <p className="mt-1.5 text-xs text-zinc-500">{m.exportBackupHint}</p>
        </div>
        <div>
          <Button variant="secondary" onClick={() => fileInput.current?.click()} disabled={busy} className="w-full">
            {busy ? m.importing : m.importBackup}
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept=".json,application/json"
            className="hidden"
            aria-label={m.importBackup}
            data-testid="backup-file"
            onChange={onFile}
          />
          <p className="mt-1.5 text-xs text-zinc-500">{m.importBackupHint}</p>
        </div>
        <div>
          <Button variant="secondary" onClick={exportGames} disabled={gameCount === 0} className="w-full">
            {m.exportGames}
          </Button>
          <p className="mt-1.5 text-xs text-zinc-500">{m.exportGamesHint(gameCount)}</p>
        </div>
      </div>
      {status && (
        <p
          role={status.tone === 'error' ? 'alert' : 'status'}
          className={cn('mt-3 text-sm', status.tone === 'error' ? 'text-red-400' : 'text-accent-400')}
        >
          {status.text}
        </p>
      )}
    </>
  );

  if (inDialog) return actions;
  return (
    <Card title={m.title}>
      <p className="max-w-3xl text-sm text-zinc-400">{m.intro}</p>
      {actions}
    </Card>
  );
}
