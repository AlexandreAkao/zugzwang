import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useDocumentTitle } from '../useDocumentTitle.ts';
import { PrevIcon } from './icons.ts';

type BackLink =
  | { backTo: string; backLabel: string }
  | { backTo?: undefined; backLabel?: undefined };

export type PageHeaderProps = {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
} & BackLink;

export function PageHeader({ title, subtitle, actions, backTo, backLabel }: PageHeaderProps) {
  useDocumentTitle(title);
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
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
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
