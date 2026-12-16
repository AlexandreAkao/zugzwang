import { useEffect, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useMessages } from '../../i18n/index.ts';
import { cn } from '../../lib/cn.ts';
import { subscribeDialogs, topDialog } from './dialogStack.ts';
import { IconButton } from './IconButton.tsx';
import { AlertIcon, CheckIcon, CloseIcon, InfoIcon } from './icons.ts';
import { uiMessages } from './messages.ts';
import { dismissToast, TOAST_DURATION_MS, useToast } from './toast.ts';

const TONES = {
  success: { icon: CheckIcon, className: 'text-success' },
  info: { icon: InfoIcon, className: 'text-info' },
  danger: { icon: AlertIcon, className: 'text-danger' },
};

const POSITION =
  'pointer-events-none fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom))] z-50 flex justify-center px-4 lg:bottom-6';

/**
 * Renders the current `toast` in an always-present live region. Mount once, at the app root.
 * While a modal `Dialog` is open the page under it is inert, so the toast goes to the top
 * dialog's own live region instead, at the same place on screen.
 */
export function ToastHost() {
  const t = useMessages(uiMessages);
  const item = useToast();
  const id = item?.id;

  useEffect(() => {
    if (id === undefined) return;
    const timer = setTimeout(dismissToast, TOAST_DURATION_MS);
    return () => clearTimeout(timer);
  }, [id]);

  const tone = item && TONES[item.tone];

  const dialog = useSyncExternalStore(subscribeDialogs, topDialog, topDialog);
  // Read at render: the region is rendered with the dialog, so it exists before the dialog opens.
  const region = dialog?.querySelector<HTMLElement>(':scope > [data-toast-region]') ?? null;

  const box = item && tone && (
    <div className="pointer-events-auto flex items-center gap-2 rounded-control border border-line bg-surface px-3 py-2 text-fg shadow-lg motion-safe:animate-[fade-in_150ms_ease-out]">
      <tone.icon size={16} aria-hidden="true" className={cn('shrink-0', tone.className)} />
      <span>{item.message}</span>
      <IconButton icon={CloseIcon} aria-label={t.dismiss} size="sm" onClick={dismissToast} />
    </div>
  );

  return (
    <>
      <div role="status" aria-live="polite" aria-atomic="true" className={POSITION}>
        {!region && box}
      </div>
      {region && box && createPortal(<div className={POSITION}>{box}</div>, region)}
    </>
  );
}
