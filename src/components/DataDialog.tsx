import { useMessages } from '../i18n/index.ts';
import { countGames } from '../lib/games.ts';
import { DataSection } from './DataSection.tsx';
import { shellMessages } from './messages.ts';
import { Dialog } from './ui/index.ts';

/** "Your data": backups, game export and local storage notices. */
export function DataDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const m = useMessages(shellMessages);
  return (
    <Dialog open={open} onClose={onClose} size="lg" title={m.data.title}>
      <p>{m.data.local}</p>
      {open && <DataSection inDialog gameCount={countGames()} />}
      <p className="mt-4 text-sm text-fg-muted">{m.data.engine}</p>
    </Dialog>
  );
}
