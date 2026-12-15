import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Board } from '../../components/Board.tsx';
import { Card, LinkButton as KitLinkButton } from '../../components/ui.tsx';
import { tx, useLocale, useMessages } from '../../i18n/index.ts';
import { listGames } from '../../lib/games.ts';
import { paths } from '../../lib/paths.ts';
import type { Opening } from '../openings/model/types.ts';
import { tacticsThemeUrl, themeLabel } from '../tactics/themes.ts';
import { formatScore } from './classify.ts';
import { buildPuzzles, drillStats, loadDrillStates, matchingDrills, type DrillFilter, type Puzzle } from './drills.ts';
import { recordReasons, renderReason } from './explain.ts';
import { fig, fixed, formatDate, percent, playerName } from './format.ts';
import { HeaderActions } from './HeaderActions.tsx';
import { computeInsights, type Insights, type TrendPoint, type WorstPosition } from './insights.ts';
import { CLASS_COLOR, CLASS_TEXT, LABELS } from './labels.ts';
import { MOVE_CLASSES } from './types.ts';
import { COMMON, INSIGHTS } from './messages.ts';
import { displayOpening } from './openings.ts';
import { loadIndex, refreshStaleIndex } from './store.ts';
import { coursesByOpening, themeForMistake, themeForMotif } from './training.ts';
import { Bar, ClassIcon, LinkButton, StatTile, TabIntro } from './ui.tsx';

export default function InsightsView() {
  const t = useMessages(INSIGHTS);
  const c = useMessages(COMMON);
  const locale = useLocale();
  // Raw data is read once; only the derived names/phrases depend on the locale.
  const [raw, setRaw] = useState(() => ({ games: listGames(), index: loadIndex() }));
  // Reviews saved by older versions get the current classes (book, brilliant, miss…) from their cached evaluations.
  useEffect(() => {
    let alive = true;
    refreshStaleIndex().then(
      (changed) => {
        if (alive && changed > 0) setRaw({ games: listGames(), index: loadIndex() });
      },
      () => {},
    );
    return () => {
      alive = false;
    };
  }, []);
  const data = useMemo(() => {
    const insights = computeInsights(raw.games, raw.index, 12, locale);
    const puzzles = buildPuzzles(raw.games, raw.index);
    const stats = drillStats(puzzles, loadDrillStates());
    return { insights, stats, puzzles };
  }, [raw, locale]);
  const courses = useMemo(() => coursesByOpening(raw.games, raw.index), [raw]);
  const { insights: ins, stats } = data;

  return (
    <div>
      {stats.due > 0 && (
        <HeaderActions>
          <KitLinkButton to={paths.reviewTrain()} variant="primary" size="sm">
            {t.train(stats.due)}
          </KitLinkButton>
        </HeaderActions>
      )}
      <TabIntro>{t.subtitle}</TabIntro>

      {ins.gamesWithoutColor > 0 && (
        <p className="mb-4 rounded-lg border border-amber-900/50 bg-amber-950/10 p-3 text-sm text-amber-200">
          {t.withoutColor(ins.gamesWithoutColor)}{' '}
          <Link to={paths.review()} className="underline">
            {t.setInGames}
          </Link>
          .
        </p>
      )}

      {ins.games === 0 ? (
        <Card>
          <p className="text-zinc-300">{t.none}</p>
          <p className="mt-1 text-sm text-zinc-400">{t.noneHelp}</p>
          <div className="mt-4 flex gap-2">
            <LinkButton to={paths.reviewImport()} variant="primary">
              {c.importGames}
            </LinkButton>
            <LinkButton to={paths.review()} variant="secondary">
              {c.myGames}
            </LinkButton>
          </div>
        </Card>
      ) : (
        <InsightsBody ins={ins} courses={courses} puzzles={data.puzzles} />
      )}
    </div>
  );
}

/** Small accent link to a trainer (opening course or tactics theme). */
function TrainLink({ to, title, children }: { to: string; title: string; children: ReactNode }) {
  return (
    <Link to={to} title={title} className="text-xs text-accent-400 hover:underline">
      {children}
    </Link>
  );
}

function RedoLink({ puzzles, filter }: { puzzles: Puzzle[]; filter: DrillFilter }) {
  const t = useMessages(INSIGHTS);
  const count = matchingDrills(puzzles, filter).length;
  if (!count) return null;
  return (
    <LinkButton to={paths.reviewTrain(filter)} variant="primary" className="mt-2">
      {t.redo(count)}
    </LinkButton>
  );
}

function InsightsBody({ ins, courses, puzzles }: { ins: Insights; courses: Map<string, Opening>; puzzles: Puzzle[] }) {
  const t = useMessages(INSIGHTS);
  const l = useMessages(LABELS);
  const locale = useLocale();
  const num = (v: number | null) => (v === null ? '—' : fixed(v, 1, locale));
  const maxPhase = Math.max(...ins.byPhase.map((p) => p.seriousPer100 ?? 0), 0.01);
  const maxPiece = Math.max(...ins.byPiece.map((p) => p.blunders + p.misses + p.mistakes + p.inaccuracies), 1);
  const maxMotif = Math.max(...ins.motifs.map((m) => m.count), 1);
  const weaknessCourse = ins.weakness?.opening ? courses.get(ins.weakness.opening) : undefined;
  return (
    <div className="flex flex-col gap-5">
      {ins.topWeakness && (
        <div className="rounded-xl border border-red-900/50 bg-red-950/10 p-4">
          <div className="text-xs uppercase tracking-wide text-red-300">{t.topWeakness}</div>
          <div className="mt-1 text-xl font-semibold text-zinc-100">{ins.topWeakness}</div>
          {weaknessCourse && (
            <LinkButton to={paths.opening(weaknessCourse.id)} variant="secondary" className="mt-3">
              {t.studyCourse(tx(weaknessCourse.name, locale))}
            </LinkButton>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <StatTile label={t.gamesReviewed} value={ins.games} />
        <StatTile label={t.avgAccuracy} value={percent(ins.avgAccuracy, 1, locale)} />
        <StatTile label={t.blundersPerGame} value={num(ins.blundersPerGame)} tone={ins.blundersPerGame && ins.blundersPerGame >= 1 ? 'bad' : undefined} />
        <StatTile label={t.mistakesPerGame} value={num(ins.mistakesPerGame)} />
        <StatTile label={t.inaccuracies} value={ins.counts.inaccuracy} hint={t.inYourMoves(String(ins.moves))} />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title={t.byPhase}>
          <ul className="flex flex-col gap-3">
            {ins.byPhase.map((p) => (
              <li key={p.phase}>
                <div className="mb-1 flex justify-between text-sm">
                  <span className="font-medium text-zinc-200">{l.phase[p.phase]}</span>
                  <span className="text-zinc-400">
                    {p.seriousPer100 === null ? t.noMoves : t.seriousPer100(fixed(p.seriousPer100, 1, locale))}
                  </span>
                </div>
                <Bar value={p.seriousPer100 ?? 0} max={maxPhase} />
                <div className="mt-1 text-xs text-zinc-500">
                  <span style={{ color: CLASS_TEXT.blunder }}>{t.nBlunders(p.blunders)}</span> ·{' '}
                  <span style={{ color: CLASS_TEXT.miss }}>{t.nMisses(p.misses)}</span> ·{' '}
                  <span style={{ color: CLASS_TEXT.mistake }}>{t.nMistakes(p.mistakes)}</span> ·{' '}
                  <span style={{ color: CLASS_TEXT.inaccuracy }}>{t.nInaccuracies(p.inaccuracies)}</span> ·{' '}
                  {t.nMoves(p.moves)}
                </div>
                <RedoLink puzzles={puzzles} filter={{ phase: p.phase }} />
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-zinc-500" title={l.phaseHeuristic}>
            {t.phaseHow}
            {l.phaseHeuristic}
          </p>
        </Card>

        <Card title={t.motifs}>
          {ins.motifs.length === 0 ? (
            <p className="text-sm text-zinc-400">{t.noMotifs}</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {ins.motifs.map((m) => {
                const theme = themeForMotif(m.motif, m.mateIn);
                return (
                  <li key={m.motif}>
                    <div className="mb-1 flex justify-between text-sm">
                      <span className="text-zinc-200">{l.motif[m.motif]}</span>
                      <span className="text-zinc-400">{t.motifCount(m.count, m.games)}</span>
                    </div>
                    <Bar value={m.count} max={maxMotif} color="#f97316" />
                    <RedoLink puzzles={puzzles} filter={{ motif: m.motif }} />
                    {theme && (
                      <div className="mt-1">
                        <TrainLink to={tacticsThemeUrl(theme)} title={t.trainThemeTitle}>
                          {t.trainTheme(themeLabel(theme, locale))}
                        </TrainLink>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title={t.byOpening}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase text-zinc-500">
                <tr>
                  <th className="pb-2 font-medium">{t.colOpening}</th>
                  <th className="pb-2 text-right font-medium">{t.colGames}</th>
                  <th className="pb-2 text-right font-medium">{t.colWdl}</th>
                  <th className="pb-2 text-right font-medium">{t.colAccuracy}</th>
                  <th className="pb-2 text-right font-medium" title={t.colSeriousTitle}>
                    {t.colSerious}
                  </th>
                </tr>
              </thead>
              <tbody>
                {ins.byOpening.map((o) => {
                  const course = courses.get(o.key);
                  return (
                    <tr key={o.key} className="border-t border-zinc-800/70">
                      <td className="py-1.5 pr-2 text-zinc-200">
                        {o.name}
                        {course && (
                          <div>
                            <TrainLink to={paths.opening(course.id)} title={t.courseTitle}>
                              {t.course(tx(course.name, locale))}
                            </TrainLink>
                          </div>
                        )}
                      </td>
                      <td className="py-1.5 text-right tabular-nums">{o.games}</td>
                      <td className="py-1.5 text-right tabular-nums text-zinc-400">
                        {o.wins}/{o.draws}/{o.losses}
                      </td>
                      <td className="py-1.5 text-right tabular-nums">{percent(o.avgAccuracy, 0, locale)}</td>
                      <td className="py-1.5 text-right tabular-nums" style={{ color: o.seriousPerGame >= 1 ? CLASS_TEXT.blunder : undefined }}>
                        {fixed(o.seriousPerGame, 1, locale)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>

        <Card title={t.byPiece}>
          {ins.byPiece.length === 0 ? (
            <p className="text-sm text-zinc-400">{t.noErrors}</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {ins.byPiece.map((p) => (
                <li key={p.piece}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span className="text-zinc-200">{l.piece[p.piece]}</span>
                    <span className="text-xs text-zinc-400">
                      {t.nBlunders(p.blunders)} · {t.nMisses(p.misses)} · {t.nMistakes(p.mistakes)} · {t.nInaccuracies(p.inaccuracies)}
                    </span>
                  </div>
                  <Bar value={p.blunders + p.misses + p.mistakes + p.inaccuracies} max={maxPiece} color="#a855f7" />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card title={t.byClass}>
        <ClassBreakdown counts={ins.counts} moves={ins.moves} />
      </Card>

      <Card title={t.trend}>
        <TrendChart points={ins.trend} />
      </Card>

      <Card title={t.worst}>
        {ins.worst.length === 0 ? (
          <p className="text-sm text-zinc-400">{t.noWorst}</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {ins.worst.map((w) => (
              <WorstCard key={`${w.gameId}:${w.ply}`} w={w} />
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

function WorstCard({ w }: { w: WorstPosition }) {
  const t = useMessages(INSIGHTS);
  const c = useMessages(COMMON);
  const l = useMessages(LABELS);
  const locale = useLocale();
  const firstReason = recordReasons(w)[0];
  const theme = themeForMistake(w);
  const opening = displayOpening(w.opening, locale);
  const arrows = [{ from: w.uci.slice(0, 2), to: w.uci.slice(2, 4), color: CLASS_COLOR[w.classification] }];
  if (w.bestMove && w.bestMove !== w.uci) arrows.push({ from: w.bestMove.slice(0, 2), to: w.bestMove.slice(2, 4), color: 'rgba(34,197,94,0.85)' });
  const moveLabel = `${w.moveNumber}${w.color === 'white' ? '.' : '...'} ${fig(w.san)}`;
  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-950/40 p-3">
      <div className="mx-auto w-full max-w-[240px]">
        <Board fen={w.fenBefore} orientation={w.color} arrows={arrows} interactive={false} />
      </div>
      <div className="mt-2 text-sm">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold">
            {t.youPlayed}
            <span style={{ color: CLASS_TEXT[w.classification] }}>{moveLabel}</span>
          </span>
          <span className="rounded px-1.5 py-0.5 text-xs font-semibold" style={{ backgroundColor: CLASS_COLOR[w.classification], color: 'var(--zz-class-fg)' }}>
            {l.classLabel[w.classification]}
          </span>
        </div>
        <div className="mt-1 text-zinc-300">
          {t.best}
          <span className="font-mono text-emerald-300">{w.bestSan ? fig(w.bestSan) : '—'}</span>
          <span className="ml-2 text-xs text-zinc-500">
            {formatScore(w.evalBefore)} → {formatScore(w.evalAfter)} · −{percent(w.winLoss, 0, locale)}
          </span>
        </div>
        {firstReason && <p className="mt-1 text-xs text-zinc-400">{fig(renderReason(firstReason, locale))}</p>}
        <p className="mt-1 truncate text-xs text-zinc-500" title={opening}>
          vs {playerName(w.opponent, locale)} · {l.phase[w.phase]} · {opening}
          {w.playedAt ? ` · ${formatDate(w.playedAt, locale)}` : ''}
        </p>
        <div className="mt-2 flex flex-wrap gap-1">
          <LinkButton to={paths.reviewGame(w.gameId, w.ply)} variant="secondary">
            {c.viewInGame}
          </LinkButton>
          <LinkButton to={paths.analysis({ fen: w.fenBefore })}>{t.analyze}</LinkButton>
          {theme && <LinkButton to={tacticsThemeUrl(theme)}>{t.trainTheme(themeLabel(theme, locale))}</LinkButton>}
        </div>
      </div>
    </div>
  );
}

function TrendChart({ points }: { points: TrendPoint[] }) {
  const t = useMessages(INSIGHTS);
  const locale = useLocale();
  if (points.length < 2) {
    return <p className="text-sm text-zinc-400">{t.trendNeedTwo}</p>;
  }
  const W = 1000;
  const H = 200;
  const pad = 28;
  const min = Math.max(0, Math.floor(Math.min(...points.map((p) => p.accuracy)) / 10) * 10 - 10);
  const max = 100;
  const x = (i: number) => pad + (i / (points.length - 1)) * (W - pad * 2);
  const y = (v: number) => H - pad - ((v - min) / (max - min)) * (H - pad * 2);
  const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.accuracy).toFixed(1)}`).join(' ');
  // Moving average over the last 5 games.
  const avg = points.map((_, i) => {
    const slice = points.slice(Math.max(0, i - 4), i + 1);
    return slice.reduce((s, p) => s + p.accuracy, 0) / slice.length;
  });
  const avgPath = avg.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const color = (r: TrendPoint['result']) => (r === 'win' ? '#22c55e' : r === 'loss' ? '#ef4444' : '#a1a1aa');
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto max-h-64 w-full" role="img" aria-label={t.trendAria}>
        {[min, (min + max) / 2, max].map((v) => (
          <g key={v}>
            <line x1={pad} x2={W - pad} y1={y(v)} y2={y(v)} stroke="#27272a" />
            <text x={2} y={y(v) + 4} fontSize={13} fill="#71717a">
              {Math.round(v)}%
            </text>
          </g>
        ))}
        <path d={path} fill="none" stroke="#52525b" strokeWidth={1.5} />
        <path d={avgPath} fill="none" stroke="#10b981" strokeWidth={2.5} />
        {points.map((p, i) => (
          <Link key={p.gameId} to={paths.reviewGame(p.gameId)}>
            <circle cx={x(i)} cy={y(p.accuracy)} r={6} fill={color(p.result)}>
              <title>{`${formatDate(p.date, locale)} vs ${playerName(p.opponent, locale)}: ${percent(p.accuracy, 1, locale)}`}</title>
            </circle>
          </Link>
        ))}
      </svg>
      <p className="mt-1 text-xs text-zinc-500">{t.trendHelp}</p>
    </div>
  );
}

/** Your moves per class across the reviewed games (chess.com-style summary). */
function ClassBreakdown({ counts, moves }: { counts: Insights['counts']; moves: number }) {
  const l = useMessages(LABELS);
  const locale = useLocale();
  const shown = MOVE_CLASSES.filter((c) => c !== 'forced' || counts.forced > 0);
  return (
    <ul className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-sm sm:grid-cols-3 lg:grid-cols-4">
      {shown.map((c) => (
        <li key={c} className="flex items-center justify-between gap-2" title={l.classHelp[c]} data-testid={`class-count-${c}`}>
          <span className="flex items-center">
            <ClassIcon cls={c} className="mr-1.5" />
            <span className="text-zinc-300">{l.classLabel[c]}</span>
          </span>
          <span className="tabular-nums" style={{ color: counts[c] > 0 ? CLASS_TEXT[c] : undefined }}>
            {counts[c] ?? 0}
            {moves > 0 && <span className="ml-1 text-xs text-zinc-500">({percent(((counts[c] ?? 0) / moves) * 100, 0, locale)})</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}
