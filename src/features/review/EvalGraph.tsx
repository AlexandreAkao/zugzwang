import type { MouseEvent } from 'react';
import { useMessages } from '../../i18n/index.ts';
import { LABELS } from './labels.ts';
import { GAME } from './messages.ts';

export interface GraphMarker {
  ply: number;
  color: string;
  label: string;
}

interface EvalGraphProps {
  /** White win% (0..100) per position (index = ply); null = not analyzed yet. */
  values: (number | null)[];
  selected: number;
  onSelect: (ply: number) => void;
  markers?: GraphMarker[];
  phaseStart?: { middlegame: number | null; endgame: number | null };
  height?: number;
}

const W = 1000;
const H = 100;

/** Win% graph over the game (White area on top of a dark background); click to jump. */
export function EvalGraph({ values, selected, onSelect, markers = [], phaseStart, height = 120 }: EvalGraphProps) {
  const t = useMessages(GAME);
  const l = useMessages(LABELS);
  const n = Math.max(values.length - 1, 1);
  const x = (i: number) => (i / n) * W;
  const y = (v: number) => H - (v / 100) * H;

  // Parallel batches leave gaps. Don't draw invented evaluations across unfinished blocks.
  let line = '';
  let area = '';
  let start = 0;
  values.forEach((value, i) => {
    if (value === null) return;
    if (i === 0 || values[i - 1] === null) start = i;
    const point = `${start === i ? 'M' : 'L'}${x(i).toFixed(1)},${y(value).toFixed(1)}`;
    line += point;
    area += point;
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

  return (
    <div
      className="relative w-full cursor-crosshair overflow-hidden rounded-lg border border-neutral-700 bg-neutral-800"
      style={{ height }}
      onClick={handleClick}
      role="slider"
      aria-label={t.graphAria}
      aria-valuemin={0}
      aria-valuemax={n}
      aria-valuenow={selected}
      tabIndex={-1}
    >
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
        {area && <path d={area} fill="#e4e4e7" />}
        <line x1={0} x2={W} y1={H / 2} y2={H / 2} stroke="#71717a" strokeWidth={1} vectorEffect="non-scaling-stroke" strokeDasharray="4 4" />
        {line && <path d={line} fill="none" stroke="#a1a1aa" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />}
        <line x1={x(selected)} x2={x(selected)} y1={0} y2={H} stroke="#10b981" strokeWidth={2} vectorEffect="non-scaling-stroke" />
      </svg>
      {phaseStart?.middlegame != null && (
        <PhaseTick left={pct(phaseStart.middlegame - 1)} label={l.phase.middlegame} />
      )}
      {phaseStart?.endgame != null && <PhaseTick left={pct(phaseStart.endgame - 1)} label={l.phase.endgame} />}
      {markers.map((m) => {
        const v = values[m.ply];
        if (v === null || v === undefined) return null;
        return (
          <button
            key={m.ply}
            type="button"
            title={m.label}
            aria-label={m.label}
            onClick={(e) => {
              e.stopPropagation();
              onSelect(m.ply);
            }}
            className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-neutral-900"
            style={{ left: pct(m.ply), top: `${100 - v}%`, backgroundColor: m.color }}
          />
        );
      })}
    </div>
  );
}

function PhaseTick({ left, label }: { left: string; label: string }) {
  return (
    <div className="pointer-events-none absolute inset-y-0 border-l border-dashed border-[#38bdf8]/60" style={{ left }}>
      <span className="ml-1 text-[10px] font-medium text-[#7dd3fc]/90">{label}</span>
    </div>
  );
}
