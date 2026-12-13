import { formatScore } from '../engine/format.ts';
import type { Score } from '../engine/types.ts';
import { winPercent } from '../engine/winPercent.ts';
import { useMessages } from '../i18n/index.ts';
import { cn } from '../lib/cn.ts';
import { EVAL_BAR } from './boardTheme.ts';
import { evalBarMessages } from './messages.ts';

export interface EvalBarProps {
  /** White-POV score, or null while unknown. */
  score: Score | null;
  orientation?: 'white' | 'black';
  className?: string;
}

/** Vertical evaluation bar (stretch it to the board height via the parent). */
export function EvalBar({ score, orientation = 'white', className }: EvalBarProps) {
  const m = useMessages(evalBarMessages);
  const pct = score ? winPercent(score) : 50;
  const whiteAhead = pct >= 50;
  const label = score ? formatScore(score, 1).replace(/^[+-]/, '') : '';
  // White's share grows from the side White sits on.
  const whiteAtBottom = orientation === 'white';
  const labelAtBottom = whiteAhead === whiteAtBottom;

  return (
    <div
      className={cn('relative w-6 shrink-0 overflow-hidden rounded-md ring-1 ring-line', className)}
      style={{ backgroundColor: EVAL_BAR.black }}
      role="meter"
      aria-label={m.label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      aria-valuetext={score ? formatScore(score) : m.none}
      title={score ? formatScore(score) : undefined}
    >
      <div
        className="absolute inset-x-0 transition-[height] duration-500 ease-out"
        style={{ height: `${pct}%`, backgroundColor: EVAL_BAR.white, ...(whiteAtBottom ? { bottom: 0 } : { top: 0 }) }}
      />
      <div className="absolute inset-x-0 top-1/2 h-px bg-danger/40" />
      {label && (
        <span
          className={cn(
            'absolute inset-x-0 text-center text-[10px] font-bold leading-none',
            labelAtBottom ? 'bottom-1' : 'top-1',
          )}
          style={{ color: whiteAhead ? EVAL_BAR.black : EVAL_BAR.white }}
        >
          {label}
        </span>
      )}
    </div>
  );
}
