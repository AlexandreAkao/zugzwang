import { useMessages } from '../i18n/index.ts';
import { shellMessages } from './messages.ts';
import { Dialog } from './ui/index.ts';

/** "Your data": where the data lives and the engine's license. */
export function DataDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const m = useMessages(shellMessages);
  return (
    <Dialog open={open} onClose={onClose} size="md" title={m.data.title}>
      <p>{m.data.local}</p>
      <p className="mt-2 text-sm text-fg-muted">{m.data.engine}</p>
    </Dialog>
  );
}
