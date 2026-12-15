import { useMessages } from '../../i18n/index.ts';
import { cn } from '../../lib/cn.ts';
import { uiMessages } from './messages.ts';

/**
 * A loading indicator, announced as a status. With `decorative` it is only seen: use it where text
 * next to it, or a live region, already says what is happening.
 */
export function Spinner({
  size = 'md',
  decorative = false,
  className,
}: {
  size?: 'sm' | 'md';
  decorative?: boolean;
  className?: string;
}) {
  const m = useMessages(uiMessages);
  return (
    <span
      {...(decorative ? { 'aria-hidden': true } : { role: 'status', 'aria-label': m.loading })}
      className={cn(
        'inline-block animate-spin rounded-full border-2 border-line border-t-accent',
        size === 'sm' ? 'h-4 w-4' : 'h-6 w-6',
        className,
      )}
    />
  );
}
