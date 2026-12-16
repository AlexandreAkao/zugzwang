import { useEffect, useId, useRef, useSyncExternalStore } from 'react';
import type { CSSProperties, KeyboardEvent, MouseEvent, ReactNode, SyntheticEvent } from 'react';
import { useMessages } from '../../i18n/index.ts';
import { cn } from '../../lib/cn.ts';
import { popDialog, pushDialog, subscribeDialogs, topDialog } from './dialogStack.ts';
import { IconButton } from './IconButton.tsx';
import { CloseIcon } from './icons.ts';
import { uiMessages } from './messages.ts';
import { ToastView } from './ToastHost.tsx';

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  variant?: 'center' | 'sheet';
  footer?: ReactNode;
  className?: string;
  children?: ReactNode;
}

const WIDTHS = { sm: '400px', md: '520px', lg: '720px' };

const VARIANTS = {
  center: 'w-[min(92vw,var(--dialog-w))]',
  sheet: 'mb-0 mt-auto w-full max-w-none rounded-b-none rounded-t-card pb-[env(safe-area-inset-bottom)]',
};

function focusIfConnected(element: Element | null): void {
  if (element instanceof HTMLElement && element.isConnected) element.focus();
}

const FOCUSABLE = 'a[href], area[href], button, input, select, textarea, iframe, summary, [tabindex], [contenteditable]';

/**
 * Controls that Tab can reach inside `root`, in document order: enabled, in the tab order, visible
 * and outside `[inert]`. A native radio group is one stop, its checked radio or else its first.
 */
function tabStops(root: HTMLElement): HTMLElement[] {
  const reachable = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (el) =>
      !el.matches(':disabled') &&
      el.tabIndex >= 0 &&
      // jsdom has no checkVisibility.
      (typeof el.checkVisibility !== 'function' || el.checkVisibility({ visibilityProperty: true })) &&
      !el.closest('[inert]'),
  );
  const isRadio = (el: HTMLElement): el is HTMLInputElement => el instanceof HTMLInputElement && el.type === 'radio' && el.name !== '';
  return reachable.filter((el) => {
    if (!isRadio(el)) return true;
    const group = reachable.filter(isRadio).filter((other) => other.name === el.name && other.form === el.form);
    return el === (group.find((radio) => radio.checked) ?? group[0]);
  });
}

/**
 * Modal on the native `<dialog>`. To focus something other than the first focusable element,
 * mark it with `data-autofocus`: React's `autoFocus` runs before the dialog is shown.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  size = 'md',
  variant = 'center',
  footer,
  className,
  children,
}: DialogProps) {
  const t = useMessages(uiMessages);
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  const openerRef = useRef<Element | null>(null);
  // On top, this dialog shows the toast itself: the page under a modal is inert.
  const isTop = useSyncExternalStore(subscribeDialogs, () => ref.current !== null && topDialog() === ref.current);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      openerRef.current = document.activeElement;
      el.showModal();
      pushDialog(el);
      el.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    } else if (!open && el.open) {
      el.close();
      focusIfConnected(openerRef.current);
    }
    if (!open) popDialog(el);
  }, [open]);

  // Unmounting while open never reaches the branch above. `isConnected` tells a real unmount
  // from StrictMode's simulated one, and `open` skips a dialog that was already closed.
  useEffect(() => {
    const el = ref.current;
    return () => {
      if (!el || el.isConnected) return;
      popDialog(el);
      if (el.open) focusIfConnected(openerRef.current);
    };
  }, []);

  // The browser closed it. A `close` we caused ourselves finds `open` false, and one that
  // arrives late (browsers queue it) finds the dialog already shown again.
  function handleClose(e: SyntheticEvent<HTMLDialogElement>) {
    if (e.target !== e.currentTarget || e.currentTarget.open) return;
    popDialog(e.currentTarget);
    if (open) onClose();
  }

  // Escape. The target check skips `cancel` bubbling up from content, e.g. a file input.
  function handleCancel(e: SyntheticEvent<HTMLDialogElement>) {
    if (e.target !== e.currentTarget) return;
    e.preventDefault();
    onClose();
  }

  function handleBackdropClick(e: MouseEvent<HTMLDialogElement>) {
    if (e.target === e.currentTarget) onClose();
  }

  // Keys stay inside the modal: React delegates at the root, so stopping here keeps the native
  // event from the pages' window-level shortcuts. Handlers on descendants have already run.
  // Tab wraps at the ends instead of leaving for the browser's own controls; no sentinel
  // elements, since each would be an empty Tab stop.
  function handleKeyDown(e: KeyboardEvent<HTMLDialogElement>) {
    e.stopPropagation();
    if (e.key !== 'Tab' || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    const stops = tabStops(e.currentTarget);
    const first = stops[0];
    const last = stops[stops.length - 1];
    if (!first || !last) return;
    const active = document.activeElement;
    let target: HTMLElement | null = null;
    if (e.shiftKey && (active === first || active === e.currentTarget)) target = last;
    else if (!e.shiftKey && active === last) target = first;
    if (!target) return;
    e.preventDefault();
    target.focus();
  }

  return (
    <dialog
      ref={ref}
      onClose={handleClose}
      onCancel={handleCancel}
      onClick={handleBackdropClick}
      onKeyDown={handleKeyDown}
      aria-labelledby={open ? titleId : undefined}
      aria-describedby={open && description ? descriptionId : undefined}
      style={{ '--dialog-w': WIDTHS[size] } as CSSProperties}
      className={cn(
        'm-auto rounded-card border border-line bg-surface p-0 text-fg shadow-2xl backdrop:bg-[rgb(0_0_0/0.6)]',
        VARIANTS[variant],
        className,
      )}
    >
      {/* Toasts said while this dialog is on top: present before they come, so they are announced.
          Rendered here, not through a portal, so the key handling above covers the toast's button. */}
      <div aria-live="polite" aria-atomic="true">
        {isTop && <ToastView floating />}
      </div>
      {open && (
        <>
          <div className="flex items-start justify-between gap-4 px-5 pt-4">
            <div>
              <h2 id={titleId} className="text-lg font-semibold">
                {title}
              </h2>
              {description && (
                <div id={descriptionId} className="mt-1 text-sm text-fg-muted">
                  {description}
                </div>
              )}
            </div>
            <IconButton icon={CloseIcon} aria-label={t.close} size="sm" className="shrink-0" onClick={onClose} />
          </div>
          <div className="px-5 py-4">{children}</div>
          {footer && <div className="flex justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
        </>
      )}
    </dialog>
  );
}
