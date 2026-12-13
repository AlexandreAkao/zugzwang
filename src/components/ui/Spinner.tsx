import { useMessages } from '../../i18n/index.ts';
import { cn } from '../../lib/cn.ts';
import { uiMessages } from './messages.ts';

export function Spinner({ size = 'md', className }: { size?: 'sm' | 'md'; className?: string }) {
  const m = useMessages(uiMessages);
  return (
    <span
      role="status"
      aria-label={m.loading}
      className={cn(
        'inline-block animate-spin rounded-full border-2 border-line border-t-accent',
        size === 'sm' ? 'h-4 w-4' : 'h-6 w-6',
        className,
      )}
    />
  );
}
