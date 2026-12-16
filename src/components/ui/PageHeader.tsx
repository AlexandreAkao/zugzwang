import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useDocumentTitle } from '../useDocumentTitle.ts';
import { PrevIcon } from './icons.ts';

type BackLink =
  | { backTo: string; backLabel: string }
  | { backTo?: undefined; backLabel?: undefined };

export type PageHeaderProps = {
  title: string;
  /** The browser tab's title, when it should say more than the heading. Defaults to `title`. */
  documentTitle?: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  /** Keeps the actions beside the title at every width, instead of under it on small screens. */
  inlineActions?: boolean;
} & BackLink;

export function PageHeader({
  title,
  documentTitle,
  subtitle,
  actions,
  inlineActions = false,
  backTo,
  backLabel,
}: PageHeaderProps) {
  useDocumentTitle(documentTitle ?? title);
  return (
    <div
      className={
        inlineActions
          ? 'mb-6 flex flex-row items-end justify-between gap-3'
          : 'mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between'
      }
    >
      <div className="min-w-0">
        {backTo && (
          <Link to={backTo} className="mb-2 inline-flex items-center gap-1 text-fg-muted hover:text-fg">
            <PrevIcon size={16} aria-hidden="true" />
            {backLabel}
          </Link>
        )}
        <h1 className="wrap-anywhere text-2xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-fg-muted">{subtitle}</p>}
      </div>
      {/* The actions wrap among themselves; a button never wraps its own label (see BUTTON_VARIANTS), and the box
          never gets narrower than its widest button. */}
      {actions && <div className="flex flex-wrap gap-2 sm:justify-end">{actions}</div>}
    </div>
  );
}
