import type { MouseEvent } from 'react';
import { EVAL_BAR, EVAL_GRAPH } from '../../components/boardTheme.ts';
import { useMessages } from '../../i18n/index.ts';
import { cn } from '../../lib/cn.ts';
import { LABELS } from './labels.ts';
import { GAME } from './messages.ts';

export interface GraphMarker {
  ply: number;
  color: string;
  label: string;
}

export interface EvalGraphProps {
  /** White win% (0..100) per position (index = ply); null = not analyzed yet. */
  values: (number | null)[];
  selected: number;
  /** The selected position in words, for `aria-valuetext` ("3... Nf6"). */
  valueText: string;
  onSelect: (ply: number) => void;
  markers?: GraphMarker[];
  /** 1-based plies where each phase begins. */
  phaseStart?: { middlegame: number | null; endgame: number | null };
  height?: number;
}

const W = 1000;
const H = 100;
/** Phase labels past this share of the width open to the left of their tick. */
const FLIP_AT = 0.75;

/**
 * Win% graph over the game: White's area over Black's background, like the evaluation bar.
 * One tab stop: the page's arrows move the selection, a click jumps to a move. The markers stay out of
 * the tab order because "Previous mistake" and "Next mistake" already reach them by keyboard.
 */
export function EvalGraph({ values, selected, valueText, onSelect, markers = [], phaseStart, height = 96 }: EvalGraphProps) {
  const t = useMessages(GAME);
  const l = useMessages(LABELS);
  const n = Math.max(values.length - 1, 1);
  const x = (i: number) => (i / n) * W;
  const y = (v: number) => H - (v / 100) * H;

  // Parallel batches leave gaps. Don't draw invented evaluations across unfinished blocks.
  let area = '';
  let start = 0;
  values.forEach((value, i) => {
    if (value === null) return;
    if (i === 0 || values[i - 1] === null) start = i;
    area += `${start === i ? 'M' : 'L'}${x(i).toFixed(1)},${y(value).toFixed(1)}`;
    if (i === values.length - 1 || values[i + 1] === null) {
      area += `L${x(i).toFixed(1)},${H}L${x(start).toFixed(1)},${H}Z`;
    }
  });

  function handleClick(e: MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    onSelect(Math.round(frac * n));
  }

  const pct = (i: number) => `${(i / n) * 100}%`;
  const ticks = [
    { ply: phaseStart?.middlegame, label: l.phase.middlegame },
    { ply: phaseStart?.endgame, label: l.phase.endgame },
  ];

  // No overflow clipping here: the focus ring and the markers at the edges reach past the box.
  return (
    <div className="relative w-full" style={{ height }}>
      <div
        className="absolute inset-0 cursor-crosshair overflow-hidden rounded-card"
        style={{ backgroundColor: EVAL_BAR.black }}
        onClick={handleClick}
        role="slider"
        aria-label={t.graphAria}
        aria-valuemin={0}
        aria-valuemax={n}
        aria-valuenow={selected}
        aria-valuetext={valueText}
        tabIndex={0}
      >
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 h-full w-full">
          {area && <path d={area} fill={EVAL_BAR.white} />}
          <line
            x1={0}
            x2={W}
            y1={H / 2}
            y2={H / 2}
            stroke={EVAL_GRAPH.guide}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
            strokeDasharray="4 4"
          />
          <line
            x1={x(selected)}
            x2={x(selected)}
            y1={0}
            y2={H}
            stroke={EVAL_GRAPH.cursor}
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      </div>
      {ticks.map(({ ply, label }) => ply != null && <PhaseTick key={label} at={(ply - 1) / n} label={label} />)}
      {markers.map((m) => {
        const v = values[m.ply];
        if (v === null || v === undefined) return null;
        return (
          <button
            key={m.ply}
            type="button"
            tabIndex={-1}
            title={m.label}
            aria-label={m.label}
            onClick={() => onSelect(m.ply)}
            className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{ left: pct(m.ply), top: `${100 - v}%`, backgroundColor: m.color, boxShadow: `0 0 0 2px ${EVAL_BAR.black}` }}
          />
        );
      })}
    </div>
  );
}

/** Dashed line where a phase begins; `at` is the share of the width (0..1). */
function PhaseTick({ at, label }: { at: number; label: string }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-y-0 border-l border-dashed"
      style={{ left: `${at * 100}%`, borderColor: EVAL_GRAPH.guide }}
    >
      <span
        className={cn(
          'absolute top-1 whitespace-nowrap bg-surface px-1 text-[11px] text-fg-muted',
          at > FLIP_AT ? 'right-full mr-1' : 'left-full ml-1',
        )}
      >
        {label}
      </span>
    </div>
  );
}
