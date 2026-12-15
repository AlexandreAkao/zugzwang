import { Link } from 'react-router-dom';
import { useLocale, useMessages } from '../../i18n/index.ts';
import { paths } from '../../lib/paths.ts';
import { DESKTOP_QUERY, useMediaQuery } from '../../lib/useMediaQuery.ts';
import { formatDate, percent, playerName } from './format.ts';
import type { TrendPoint } from './insights.ts';
import { INSIGHTS } from './messages.ts';

// Classes, not `fill`/`stroke` attributes: `var()` is unreliable in SVG presentation attributes.
const POINT_FILL: Record<TrendPoint['result'], string> = {
  win: 'fill-success',
  loss: 'fill-danger',
  draw: 'fill-fg-muted',
  unknown: 'fill-fg-muted',
};

/**
 * Drawing area per layout, in viewBox units. The phone gets a narrower canvas so the labels keep
 * a readable size once the chart shrinks to the screen's width, and from 640px a middle one, so
 * they do not grow to twice that size either. `left` keeps room for "100%" right-aligned 6 units
 * before it: the SVG clips what starts left of 0.
 */
const CANVAS = {
  phone: { width: 360, height: 180, left: 48, right: 10, vertical: 14, dot: 5 },
  tablet: { width: 720, height: 220, left: 48, right: 12, vertical: 16, dot: 6 },
  desktop: { width: 1000, height: 200, left: 48, right: 16, vertical: 16, dot: 6 },
} as const;

/** Tailwind's `sm`, where the middle canvas starts. */
const TABLET_QUERY = '(min-width: 40rem)';

/** Moving average over the last 5 games. */
function movingAverage(points: TrendPoint[]): number[] {
  return points.map((_, i) => {
    const slice = points.slice(Math.max(0, i - 4), i + 1);
    return slice.reduce((s, p) => s + p.accuracy, 0) / slice.length;
  });
}

/** Accuracy per reviewed game, each dot a link to its review, with the 5-game average. */
export function TrendChart({ points }: { points: TrendPoint[] }) {
  const t = useMessages(INSIGHTS);
  const locale = useLocale();
  const desktop = useMediaQuery(DESKTOP_QUERY);
  const tablet = useMediaQuery(TABLET_QUERY);
  if (points.length < 2) {
    return <p className="text-fg-muted">{t.trendNeedTwo}</p>;
  }
  const { width, height, left, right, vertical, dot } = desktop ? CANVAS.desktop : tablet ? CANVAS.tablet : CANVAS.phone;
  const min = Math.max(0, Math.floor(Math.min(...points.map((p) => p.accuracy)) / 10) * 10 - 10);
  const max = 100;
  const x = (i: number) => left + (i / (points.length - 1)) * (width - left - right);
  const y = (v: number) => height - vertical - ((v - min) / (max - min)) * (height - vertical * 2);
  const line = (values: number[]) => values.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full" role="group" aria-label={t.trendAria}>
        {[min, (min + max) / 2, max].map((v) => (
          <g key={v}>
            <line x1={left} x2={width - right} y1={y(v)} y2={y(v)} className="stroke-line" vectorEffect="non-scaling-stroke" />
            <text x={left - 6} y={y(v) + 4} textAnchor="end" fontSize={14} className="fill-fg-muted tabular-nums">
              {Math.round(v)}%
            </text>
          </g>
        ))}
        <path d={line(points.map((p) => p.accuracy))} fill="none" strokeWidth={1.5} className="stroke-line-strong" vectorEffect="non-scaling-stroke" />
        <path d={line(movingAverage(points))} fill="none" strokeWidth={2.5} className="stroke-accent" vectorEffect="non-scaling-stroke" />
        {points.map((p, i) => {
          const name = t.trendPoint(formatDate(p.date, locale), playerName(p.opponent, locale), percent(p.accuracy, 1, locale));
          return (
            // Focus shows as the accent ring below: not every browser draws an outline on an SVG link, and the
            // global :focus-visible outline is unlayered, so only an inline style turns it off here.
            <Link key={p.gameId} to={paths.reviewGame(p.gameId)} aria-label={name} className="group" style={{ outline: 'none' }}>
              <title>{name}</title>
              <circle
                cx={x(i)}
                cy={y(p.accuracy)}
                r={dot + 4}
                fill="none"
                strokeWidth={2}
                className="stroke-accent opacity-0 group-focus-visible:opacity-100"
                vectorEffect="non-scaling-stroke"
              />
              <circle cx={x(i)} cy={y(p.accuracy)} r={dot} className={POINT_FILL[p.result]} />
            </Link>
          );
        })}
      </svg>
      <p className="mt-2 text-xs text-fg-muted">{t.trendHelp}</p>
    </div>
  );
}
