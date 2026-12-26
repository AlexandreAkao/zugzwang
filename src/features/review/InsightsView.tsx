import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Board } from '../../components/Board.tsx';
import { BOARD_ARROW } from '../../components/boardTheme.ts';
import {
  AlertIcon,
  AnalysisIcon,
  AnalyzeIcon,
  Card,
  EmptyState,
  FeedbackBox,
  LinkButton,
  ProgressBar,
  SectionTitle,
  Stat,
} from '../../components/ui.tsx';
import { tx, useLocale, useMessages } from '../../i18n/index.ts';
import { cn } from '../../lib/cn.ts';
import { listGames } from '../../lib/games.ts';
import { paths } from '../../lib/paths.ts';
import { DESKTOP_QUERY, useMediaQuery } from '../../lib/useMediaQuery.ts';
import type { Opening } from '../openings/model/types.ts';
import { tacticsThemeUrl, themeLabel } from '../tactics/themes.ts';
import { displayLoss, formatScore } from './classify.ts';
import { buildPuzzles, drillStats, loadDrillStates, matchingDrills, type DrillFilter, type Puzzle } from './drills.ts';
import { recordReasons, renderReason } from './explain.ts';
import { fig, fixed, formatDate, moveLabel, percent, playerName } from './format.ts';
import { HeaderActions } from './HeaderActions.tsx';
import { computeInsights, emptyReason, type Insights, type WorstPosition } from './insights.ts';
import { BarLabel, PhaseBar } from './PhaseBar.tsx';
import { CLASS_COLOR, CLASS_TEXT, LABELS } from './labels.ts';
import { CHANCE_KINDS, MOVE_CLASSES } from './types.ts';
import { COMMON, INSIGHTS } from './messages.ts';
import { displayOpening } from './openings.ts';
import { loadIndex, refreshStaleIndex } from './store.ts';
import { coursesByOpening, themeForMistake, themeForMotif } from './training.ts';
import { TrendChart } from './TrendChart.tsx';
import { ClassBadge, ClassIcon, TabIntro } from './ui.tsx';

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
    // The buttons beside the figures stand for the same games as the figures: not those against the bot.
    const counted = buildPuzzles(raw.games.filter((g) => g.source !== 'bot'), raw.index);
    return { insights, stats, counted };
  }, [raw, locale]);
  const courses = useMemo(() => coursesByOpening(raw.games, raw.index), [raw]);
  const { insights: ins, stats } = data;
  const reason = emptyReason(ins);

  return (
    <div>
      {stats.due > 0 && (
        <HeaderActions>
          <LinkButton to={paths.reviewTrain()} variant="primary" size="sm">
            {t.train(stats.due)}
          </LinkButton>
        </HeaderActions>
      )}
      <TabIntro>{t.subtitle}</TabIntro>

      <div className="flex flex-col gap-6">
        {ins.gamesWithoutColor > 0 && (
          <FeedbackBox
            tone="warning"
            icon={AlertIcon}
            actions={
              <LinkButton to={paths.review()} size="sm">
                {t.setInGames}
              </LinkButton>
            }
          >
            {t.withoutColor(ins.gamesWithoutColor)}
          </FeedbackBox>
        )}

        {ins.games === 0 ? (
          <EmptyState
            icon={AnalysisIcon}
            title={t[reason]}
            titleAs="h2"
            description={{ none: t.noneHelp, onlyBot: t.onlyBotHelp, noneCounted: t.againstBot(ins.gamesAgainstBot) }[reason]}
            action={
              <LinkButton to={paths.reviewImport()} variant="primary">
                {c.importGames}
              </LinkButton>
            }
            secondaryAction={<LinkButton to={paths.review()}>{c.myGames}</LinkButton>}
          />
        ) : (
          <>
            <InsightsBody ins={ins} courses={courses} puzzles={data.counted} />
            {ins.gamesAgainstBot > 0 && <p className="text-fg-muted">{t.againstBot(ins.gamesAgainstBot)}</p>}
          </>
        )}
      </div>
    </div>
  );
}

/** Small accent link to a trainer (opening course or tactics theme). */
function TrainLink({ to, title, children }: { to: string; title: string; children: ReactNode }) {
  return (
    <LinkButton to={to} title={title} variant="link">
      {children}
    </LinkButton>
  );
}

function RedoLink({ puzzles, filter }: { puzzles: Puzzle[]; filter: DrillFilter }) {
  const t = useMessages(INSIGHTS);
  const count = matchingDrills(puzzles, filter).length;
  if (!count) return null;
  return (
    <LinkButton to={paths.reviewTrain(filter)} size="sm" className="mt-2">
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
    <div className="flex flex-col gap-6">
      {ins.topWeakness && (
        <Card className="border-l-[3px] border-l-danger">
          <p className="text-label font-semibold uppercase tracking-wide text-danger-text">{t.topWeakness}</p>
          <p className="mt-1 text-reading font-semibold">{ins.topWeakness}</p>
          {weaknessCourse && (
            <LinkButton to={paths.opening(weaknessCourse.id)} size="sm" className="mt-3">
              {t.studyCourse(tx(weaknessCourse.name, locale))}
            </LinkButton>
          )}
        </Card>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Stat label={t.gamesReviewed} value={ins.games} />
        <Stat label={t.avgAccuracy} value={percent(ins.avgAccuracy, 1, locale)} />
        <Stat
          label={t.blundersPerGame}
          value={num(ins.blundersPerGame)}
          tone={ins.blundersPerGame !== null && ins.blundersPerGame >= 1 ? 'danger' : 'neutral'}
        />
        <Stat label={t.mistakesPerGame} value={num(ins.mistakesPerGame)} />
        <Stat label={t.inaccuracies} value={ins.counts.inaccuracy} hint={t.inYourMoves(String(ins.moves))} />
      </div>

      {ins.chances.total > 0 && <OpponentMistakes chances={ins.chances} puzzles={puzzles} />}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={t.byPhase}>
          <ul className="flex flex-col gap-4">
            {ins.byPhase.map((p) => (
              <li key={p.phase}>
                <PhaseBar phase={p.phase} seriousPer100={p.seriousPer100} max={maxPhase}>
                  <p className="mt-1 text-xs text-fg-muted">
                    <span style={{ color: CLASS_TEXT.blunder }}>{t.nBlunders(p.blunders)}</span> ·{' '}
                    <span style={{ color: CLASS_TEXT.miss }}>{t.nMisses(p.misses)}</span> ·{' '}
                    <span style={{ color: CLASS_TEXT.mistake }}>{t.nMistakes(p.mistakes)}</span> ·{' '}
                    <span style={{ color: CLASS_TEXT.inaccuracy }}>{t.nInaccuracies(p.inaccuracies)}</span> · {t.nMoves(p.moves)}
                  </p>
                  <RedoLink puzzles={puzzles} filter={{ phase: p.phase }} />
                </PhaseBar>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-fg-muted" title={l.phaseHeuristic}>
            {t.phaseHow}
            {l.phaseHeuristic}
          </p>
        </Card>

        <Card title={t.motifs}>
          {ins.motifs.length === 0 ? (
            <p className="text-fg-muted">{t.noMotifs}</p>
          ) : (
            <ul className="flex flex-col gap-4">
              {ins.motifs.map((m) => {
                const theme = themeForMotif(m.motif, m.mateIn);
                return (
                  <li key={m.motif}>
                    <BarLabel label={l.motif[m.motif]}>{t.motifCount(m.count, m.games)}</BarLabel>
                    <ProgressBar size="sm" tone="warning" value={m.count} max={maxMotif} aria-label={l.motif[m.motif]} />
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

      <div className="grid gap-4 lg:grid-cols-2">
        <OpeningBreakdown ins={ins} courses={courses} />

        <Card title={t.byPiece}>
          {ins.byPiece.length === 0 ? (
            <p className="text-fg-muted">{t.noErrors}</p>
          ) : (
            <ul className="flex flex-col gap-4">
              {ins.byPiece.map((p) => (
                <li key={p.piece}>
                  <BarLabel label={l.piece[p.piece]}>
                    <span className="text-xs">
                      {t.nBlunders(p.blunders)} · {t.nMisses(p.misses)} · {t.nMistakes(p.mistakes)} · {t.nInaccuracies(p.inaccuracies)}
                    </span>
                  </BarLabel>
                  <ProgressBar
                    size="sm"
                    tone="info"
                    value={p.blunders + p.misses + p.mistakes + p.inaccuracies}
                    max={maxPiece}
                    aria-label={l.piece[p.piece]}
                  />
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

      <section>
        <SectionTitle className="mb-3">{t.worst}</SectionTitle>
        {ins.worst.length === 0 ? (
          <p className="text-fg-muted">{t.noWorst}</p>
        ) : (
          <>
            <p className="mb-3 text-xs text-fg-muted">{t.worstNote}</p>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {ins.worst.map((w) => (
                <li key={`${w.gameId}:${w.ply}`}>
                  <WorstCard w={w} />
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}

/** Below this many, a percentage would swing too much with each game. */
const MIN_CHANCES_FOR_RATE = 5;

/** How many of the opponents' serious mistakes the user punished, and the drills of the ones that got away. */
function OpponentMistakes({ chances, puzzles }: { chances: Insights['chances']; puzzles: Puzzle[] }) {
  const t = useMessages(INSIGHTS);
  const l = useMessages(LABELS);
  const locale = useLocale();
  const { total, taken, missed } = chances;
  const rate = total >= MIN_CHANCES_FOR_RATE ? percent((taken / total) * 100, 0, locale) : null;
  const kinds = CHANCE_KINDS.filter((kind) => missed[kind] > 0).sort((a, b) => missed[b] - missed[a]);
  return (
    <Card title={t.opponentMistakes}>
      <p className="text-xl font-semibold tabular-nums">{t.punished(taken, total, rate)}</p>
      {kinds.length > 0 && (
        <>
          <p className="mt-4 text-fg-muted">{t.letGo(total - taken)}</p>
          <ul className="mt-1 divide-y divide-line sm:max-w-md">
            {kinds.map((kind) => (
              <li key={kind} className="flex min-h-11 items-center gap-3 py-1.5">
                <span className="flex-1">{l.chanceKind[kind]}</span>
                <span className="tabular-nums">{missed[kind]}</span>
                {/* No count: the queue also has the games against the bot, so it can be longer than this row. */}
                {matchingDrills(puzzles, { chance: kind }).length > 0 && (
                  <LinkButton to={paths.reviewTrain({ chance: kind })} size="sm" aria-label={`${t.trainKind}: ${l.chanceKind[kind]}`}>
                    {t.trainKind}
                  </LinkButton>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="mt-4 text-xs text-fg-muted">{t.opponentMistakesNote}</p>
    </Card>
  );
}

/**
 * Games, results, accuracy and serious errors per opening: a table from `lg`, and below it one
 * item per opening in the same card, its figures in two columns.
 */
function OpeningBreakdown({ ins, courses }: { ins: Insights; courses: Map<string, Opening> }) {
  const t = useMessages(INSIGHTS);
  const locale = useLocale();
  const desktop = useMediaQuery(DESKTOP_QUERY);
  const courseLink = (key: string) => {
    const course = courses.get(key);
    return (
      course && (
        <div>
          <TrainLink to={paths.opening(course.id)} title={t.courseTitle}>
            {t.course(tx(course.name, locale))}
          </TrainLink>
        </div>
      )
    );
  };
  const serious = (v: number) => cn('tabular-nums', v >= 1 && 'text-danger-text');
  return (
    // min-w-0: a grid item would otherwise grow to the table's width instead of letting it scroll.
    <Card title={t.byOpening} className="min-w-0">
      {desktop ? (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="text-left text-fg-muted">
              <tr>
                <th className="pb-2 font-medium">{t.colOpening}</th>
                <th className="pb-2 pl-3 text-right font-medium">{t.colGames}</th>
                <th className="pb-2 pl-3 text-right font-medium">{t.colWdl}</th>
                <th className="pb-2 pl-3 text-right font-medium">{t.colAccuracy}</th>
                <th className="pb-2 pl-3 text-right font-medium">{t.colSerious}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line border-t border-line">
              {ins.byOpening.map((o) => (
                <tr key={o.key}>
                  <td className="py-2 pr-2">
                    {o.name}
                    {courseLink(o.key)}
                  </td>
                  <td className="py-2 pl-3 text-right tabular-nums">{o.games}</td>
                  <td className="py-2 pl-3 text-right tabular-nums text-fg-muted">
                    {o.wins}/{o.draws}/{o.losses}
                  </td>
                  <td className="py-2 pl-3 text-right tabular-nums">{percent(o.avgAccuracy, 0, locale)}</td>
                  <td className={cn('py-2 pl-3 text-right', serious(o.seriousPerGame))}>{fixed(o.seriousPerGame, 1, locale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <ul className="divide-y divide-line">
          {ins.byOpening.map((o) => (
            <li key={o.key} className="py-3 first:pt-0 last:pb-0">
              <p className="font-medium">{o.name}</p>
              {courseLink(o.key)}
              <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2">
                <OpeningFigure label={t.colGames}>
                  <span className="tabular-nums">{o.games}</span>
                </OpeningFigure>
                <OpeningFigure label={t.colWdl}>
                  <span className="tabular-nums">
                    {o.wins}/{o.draws}/{o.losses}
                  </span>
                </OpeningFigure>
                <OpeningFigure label={t.colAccuracy}>
                  <span className="tabular-nums">{percent(o.avgAccuracy, 0, locale)}</span>
                </OpeningFigure>
                <OpeningFigure label={t.colSerious}>
                  <span className={serious(o.seriousPerGame)}>{fixed(o.seriousPerGame, 1, locale)}</span>
                </OpeningFigure>
              </dl>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-fg-muted">{t.seriousNote}</p>
    </Card>
  );
}

/** One figure of an opening's item: its muted label over the value. */
function OpeningFigure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-fg-muted">{label}</dt>
      <dd>{children}</dd>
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
  if (w.bestMove && w.bestMove !== w.uci) arrows.push({ from: w.bestMove.slice(0, 2), to: w.bestMove.slice(2, 4), color: BOARD_ARROW.success });
  const label = moveLabel(w, fig(w.san));
  // The class is on the player's curve and the list is sorted on the objective one: a rated game
  // shows both losses, each named; a game without ratings has one scale and one number.
  const objective = percent(displayLoss(w.winLoss, 0), 0, locale);
  const rated = w.ratedWinLoss === undefined ? objective : percent(displayLoss(w.ratedWinLoss, 0), 0, locale);
  // Each number stays on one line with its name when the card wraps.
  const lossText =
    rated === objective ? (
      `−${objective}`
    ) : (
      <>
        <span className="whitespace-nowrap">{t.lossAtLevel(rated)}</span> ·{' '}
        <span className="whitespace-nowrap">{t.lossObjective(objective)}</span>
      </>
    );
  return (
    <Card as="div" padding="sm" className="flex h-full flex-col gap-2">
      <div className="mx-auto w-full max-w-[240px]">
        <Board fen={w.fenBefore} orientation={w.color} arrows={arrows} interactive={false} />
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold">
          {t.youPlayed}
          <span className="tabular-nums" style={{ color: CLASS_TEXT[w.classification] }}>
            {label}
          </span>
        </span>
        <ClassBadge cls={w.classification} />
      </div>
      <p>
        {t.best}
        <span className="font-semibold text-success-text">{w.bestSan ? fig(w.bestSan) : '—'}</span>
        <span className="ml-2 text-xs tabular-nums text-fg-muted">
          {formatScore(w.evalBefore)} → {formatScore(w.evalAfter)} · {lossText}
        </span>
      </p>
      {firstReason && <p className="text-xs text-fg-muted">{fig(renderReason(firstReason, locale))}</p>}
      <p className="text-xs text-fg-muted">
        {t.versus(playerName(w.opponent, locale))} · {l.phase[w.phase]} · {opening}
        {w.playedAt ? ` · ${formatDate(w.playedAt, locale)}` : ''}
      </p>
      <div className="mt-auto flex flex-wrap gap-2 pt-1">
        <LinkButton to={paths.reviewGame(w.gameId, w.ply)} size="sm">
          {c.viewInGame}
        </LinkButton>
        <LinkButton to={paths.analysis({ fen: w.fenBefore })} variant="ghost" size="sm" icon={AnalyzeIcon}>
          {t.analyze}
        </LinkButton>
        {theme && (
          <LinkButton to={tacticsThemeUrl(theme)} variant="ghost" size="sm">
            {t.trainTheme(themeLabel(theme, locale))}
          </LinkButton>
        )}
      </div>
    </Card>
  );
}

/** Your moves per class across the reviewed games (chess.com-style summary). */
function ClassBreakdown({ counts, moves }: { counts: Insights['counts']; moves: number }) {
  const l = useMessages(LABELS);
  const locale = useLocale();
  const shown = MOVE_CLASSES.filter((c) => c !== 'forced' || counts.forced > 0);
  return (
    <ul className="grid grid-cols-2 gap-x-6 gap-y-1.5 sm:grid-cols-3 lg:grid-cols-4">
      {shown.map((c) => (
        <li key={c} className="flex items-center justify-between gap-2" title={l.classHelp[c]} data-testid={`class-count-${c}`}>
          <span className="flex items-center">
            <ClassIcon cls={c} className="mr-1.5" />
            <span>{l.classLabel[c]}</span>
          </span>
          <span className="tabular-nums" style={{ color: counts[c] > 0 ? CLASS_TEXT[c] : undefined }}>
            {counts[c] ?? 0}
            {moves > 0 && <span className="ml-1 text-xs text-fg-muted">({percent(((counts[c] ?? 0) / moves) * 100, 0, locale)})</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}
