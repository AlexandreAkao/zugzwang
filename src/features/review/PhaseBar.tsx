import type { ReactNode } from 'react';
import { ProgressBar } from '../../components/ui/index.ts';
import { useLocale, useMessages } from '../../i18n/index.ts';
import { fixed } from './format.ts';
import { LABELS } from './labels.ts';
import { INSIGHTS } from './messages.ts';
import type { Phase } from './types.ts';

/** A bar's item name and its figures, on the line above the bar. */
export function BarLabel({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="mb-1 flex items-baseline justify-between gap-2">
      <span className="font-medium">{label}</span>
      <span className="text-right text-fg-muted tabular-nums">{children}</span>
    </div>
  );
}

/**
 * A phase's serious errors per 100 moves: its name and figure over a danger bar scaled to `max`.
 * `children` follow the bar. The caller gives the list item.
 */
export function PhaseBar({
  phase,
  seriousPer100,
  max,
  children,
}: {
  phase: Phase;
  seriousPer100: number | null;
  max: number;
  children?: ReactNode;
}) {
  const t = useMessages(INSIGHTS);
  const l = useMessages(LABELS);
  const locale = useLocale();
  return (
    <>
      <BarLabel label={l.phase[phase]}>
        {seriousPer100 === null ? t.noMoves : t.seriousPer100(fixed(seriousPer100, 1, locale))}
      </BarLabel>
      <ProgressBar size="sm" tone="danger" value={seriousPer100 ?? 0} max={max} aria-label={l.phase[phase]} />
      {children}
    </>
  );
}
