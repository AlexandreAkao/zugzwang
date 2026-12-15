import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Board, type BoardArrow } from '../../components/Board.tsx';
import { useDocumentTitle } from '../../components/useDocumentTitle.ts';
import { EvalBar } from '../../components/EvalBar.tsx';
import { Button, Card, PageHeader, Spinner } from '../../components/ui.tsx';
import { ClockIcon } from '../../components/ui/icons.ts';
import { useLocale, useMessages } from '../../i18n/index.ts';
import { tacticsThemeUrl, themeLabel } from '../tactics/themes.ts';
import { cn } from '../../lib/cn.ts';
import { getGame, type StoredGame } from '../../lib/games.ts';
import { playMoveSound } from '../../lib/moveSound.ts';
import { QUERY, paths } from '../../lib/paths.ts';
import { isMistakeMove } from './analyze.ts';
import { fenTurn, formatScore, opposite, positionWhiteWin, sameMove } from './classify.ts';
import { formatClock, replayClocks } from './clocks.ts';
import { EvalGraph, type GraphMarker } from './EvalGraph.tsx';
import { renderReasons } from './explain.ts';
import { ClassGlyph } from './ClassGlyph.tsx';
import { CLASS_COLOR, CLASS_TEXT, hasCompactGlyph, LABELS } from './labels.ts';
import { COMMON, GAME } from './messages.ts';
import { displayOpening } from './openings.ts';
import { parseGame, type ParsedGame } from './pgn.ts';
import { loadSettings, saveSettings } from './store.ts';
import { MOVE_CLASSES, type Color, type GameReview, type MoveClass, type MoveReview, type ReviewSettings } from './types.ts';
import { themeForMistake } from './training.ts';
import { useReviewRunner } from './useReviewRunner.ts';
import { fig, figLine, fixed, formatDate, percent, playerName } from './format.ts';
import { ClassIcon, ClassLegend, LinkButton, ResultBadge } from './ui.tsx';

const BEST_ARROW = 'rgba(34, 197, 94, 0.85)';
/** Moves marked on the eval graph (chess.com marks the key moments). */
const GRAPH_CLASSES: MoveClass[] = ['brilliant', 'great', 'miss', 'mistake', 'blunder'];
/** Classes whose move needs no "best line" box (the move was as good as it gets). */
const TOP_CLASSES: MoveClass[] = ['brilliant', 'great', 'best', 'forced'];

/** Was the played move the engine's own choice? */
function playedBest(m: MoveReview): boolean {
  return TOP_CLASSES.includes(m.classification) || (!!m.bestMove && sameMove(m.uci, m.bestMove));
}

type PresetLabel = 'presetQuick' | 'presetBalanced' | 'presetNormal' | 'presetDeep' | 'preset300' | 'preset1000';

const PRESETS: { id: string; label: PresetLabel; settings: Omit<ReviewSettings, 'multiPv'> }[] = [
  { id: 'd10', label: 'presetQuick', settings: { depth: 10, movetimeMs: null } },
  { id: 'd12', label: 'presetBalanced', settings: { depth: 12, movetimeMs: null } },
  { id: 'd14', label: 'presetNormal', settings: { depth: 14, movetimeMs: null } },
  { id: 'd18', label: 'presetDeep', settings: { depth: 18, movetimeMs: null } },
  { id: 't300', label: 'preset300', settings: { depth: 14, movetimeMs: 300 } },
  { id: 't1000', label: 'preset1000', settings: { depth: 14, movetimeMs: 1000 } },
];

function presetOf(s: ReviewSettings): string {
  if (s.movetimeMs) return s.movetimeMs >= 1000 ? 't1000' : 't300';
  if (s.depth === 12) return 'd12';
  return s.depth <= 10 ? 'd10' : s.depth >= 18 ? 'd18' : 'd14';
}

export default function GameReviewView() {
  const { id = '' } = useParams();
  const game = useMemo(() => getGame(id), [id]);
  if (!game) return <ReviewError kind="notFound" />;
  return <GameReview key={game.id} game={game} />;
}

function ReviewError({ kind }: { kind: 'notFound' | 'pgnUnreadable' }) {
  const t = useMessages(GAME);
  const message = t[kind];
  useDocumentTitle(message);
  return (
    <Card>
      <p className={kind === 'notFound' ? 'text-zinc-300' : 'text-red-300'}>{message}</p>
      {kind === 'notFound' && (
        <Link to={paths.review()} className="mt-3 inline-block text-sm text-accent-400 hover:underline">
          {t.backToGames}
        </Link>
      )}
    </Card>
  );
}

function GameReview({ game }: { game: StoredGame }) {
  const t = useMessages(GAME);
  const l = useMessages(LABELS);
  const locale = useLocale();
  const parsed = useMemo<ParsedGame | null>(() => {
    try {
      return parseGame(game.pgn);
    } catch {
      return null;
    }
  }, [game.pgn]);
  const clocks = useMemo(() => parsed && replayClocks(parsed, game.moveClockSeconds), [parsed, game.moveClockSeconds]);
  const [settings, setSettings] = useState<ReviewSettings>(() => loadSettings());
  const runner = useReviewRunner(game, parsed, settings);
  const [searchParams] = useSearchParams();
  const total = parsed ? parsed.plies.length : 0;
  const [ply, setPly] = useState(() => {
    const q = Number(searchParams.get(QUERY.ply));
    return Number.isInteger(q) && q >= 0 ? Math.min(q, total) : 0;
  });
  const [flipped, setFlipped] = useState(false);
  const [showBefore, setShowBefore] = useState(false);
  const shownPly = showBefore && ply > 0 ? ply - 1 : ply;

  // Only navigation plays audio. Opening a deep link or toggling the preview stays silent.
  const previousPly = useRef(ply);
  useEffect(() => {
    if (ply === previousPly.current) return;
    previousPly.current = ply;
    const played = parsed?.plies[shownPly - 1];
    if (played) playMoveSound(played.san);
  }, [parsed, ply, shownPly]);

  const autoStarted = useRef(false);
  // Refs survive StrictMode's simulated remount; reset so the remount can auto-start again.
  useEffect(
    () => () => {
      autoStarted.current = false;
    },
    [],
  );

  // Auto-start the review the first time a game without cached analysis is opened.
  const { review, status, start } = runner;
  useEffect(() => {
    if (!autoStarted.current && !review && status === 'idle' && parsed && parsed.plies.length > 0) {
      autoStarted.current = true;
      start();
    }
  }, [review, status, start, parsed]);

  // Keyboard navigation.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      if (e.key === 'ArrowLeft') setPly((p) => Math.max(0, p - 1));
      else if (e.key === 'ArrowRight') setPly((p) => Math.min(total, p + 1));
      else if (e.key === 'Home') setPly(0);
      else if (e.key === 'End') setPly(total);
      else if (e.key === 'f' || e.key === 'F') setFlipped((f) => !f);
      else return;
      e.preventDefault();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [total]);

  if (!parsed) return <ReviewError kind="pgnUnreadable" />;

  const positions = review?.evals ?? runner.partial;
  const values = review ? review.whiteWins : parsed.fens.map((_, i) => (positions[i] ? positionWhiteWin(positions[i]) : null));
  const move: MoveReview | undefined = review && ply > 0 ? review.moves[ply - 1] : undefined;
  const plyInfo = ply > 0 ? parsed.plies[ply - 1] : undefined;
  const fen = parsed.fens[shownPly];
  const evalPos = positions[shownPly];
  const orientation = (game.playerColor === 'black') !== flipped ? 'black' : 'white';
  const turn = shownPly === total && game.result !== '*' ? null : fenTurn(fen);
  const topColor = opposite(orientation);
  const { WhiteElo, BlackElo } = parsed.headers;

  function playerRow(color: Color) {
    return (
      <PlayerRow
        color={color}
        name={playerName(game[color], locale)}
        rating={color === 'white' ? WhiteElo : BlackElo}
        clock={clocks?.[shownPly][color]}
        isTurn={turn === color}
      />
    );
  }

  const arrows: BoardArrow[] = [];
  if (move) {
    const bad = isMistakeMove(move);
    if (bad || showBefore) arrows.push({ from: move.from, to: move.to, color: CLASS_COLOR[move.classification] });
    if (move.bestMove && !playedBest(move)) {
      arrows.push({ from: move.bestMove.slice(0, 2), to: move.bestMove.slice(2, 4), color: BEST_ARROW });
    }
  }
  const badge =
    move && plyInfo && !showBefore
      ? {
          square: plyInfo.to,
          icon: <ClassGlyph cls={move.classification} />,
          color: CLASS_COLOR[move.classification],
          label: l.classLabel[move.classification],
          compact: hasCompactGlyph(move.classification),
        }
      : null;

  const markers: GraphMarker[] = review
    ? review.moves
        .filter((m) => GRAPH_CLASSES.includes(m.classification) || m.missedMate !== null)
        .map((m) => ({
          ply: m.ply,
          color: CLASS_COLOR[m.classification],
          label: `${m.moveNumber}${m.color === 'white' ? '.' : '...'} ${fig(m.san)} — ${l.classLabel[m.classification]}`,
        }))
    : [];

  const mine = (m: MoveReview) => !game.playerColor || m.color === game.playerColor;
  const nextMistake = review?.moves.find((m) => m.ply > ply && isMistakeMove(m) && mine(m));
  const prevMistake = review ? [...review.moves].reverse().find((m) => m.ply < ply && isMistakeMove(m) && mine(m)) : undefined;

  function changeSettings(next: ReviewSettings) {
    setSettings(next);
    saveSettings(next);
  }

  return (
    <div>
      <PageHeader
        title={`${playerName(game.white, locale)} × ${playerName(game.black, locale)}`}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <ResultBadge result={game.result} color={game.playerColor} />
            <span>{displayOpening(game.opening ?? null, locale)}</span>
            {game.playedAt && <span>· {formatDate(game.playedAt, locale)}</span>}
            {game.playerColor && <span>· {t.youPlayed(l.color[game.playerColor])}</span>}
          </span>
        }
        actions={
          <>
            <LinkButton to={paths.analysis({ pgn: game.pgn })}>{t.openInAnalysis}</LinkButton>
            <LinkButton to={paths.review()}>{t.gamesBack}</LinkButton>
          </>
        }
      />

      <AnalysisBar
        status={runner.status}
        progress={runner.progress}
        error={runner.error}
        storageWarning={runner.storageWarning}
        hasReview={!!review}
        isPreview={runner.isPreview}
        canResume={runner.canResume}
        settings={settings}
        onSettings={changeSettings}
        onStart={start}
        onCancel={runner.cancel}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)]">
        <div className="min-w-0">
          <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-2">
            {playerRow(topColor)}
            <EvalBar className="col-start-1 row-start-2" score={evalPos ? evalPos.score : null} orientation={orientation} />
            <Board
              fen={fen}
              orientation={orientation}
              arrows={arrows}
              lastMove={plyInfo && !showBefore ? { from: plyInfo.from, to: plyInfo.to } : null}
              squareBadge={badge}
              className="col-start-2 row-start-2 min-w-0"
            />
            {playerRow(orientation)}
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1">
              <Button size="sm" onClick={() => setPly(0)} aria-label={t.navStart} title={t.navStartTitle}>⏮</Button>
              <Button size="sm" onClick={() => setPly((p) => Math.max(0, p - 1))} aria-label={t.navPrev} title={t.navPrevTitle}>◀</Button>
              <Button size="sm" onClick={() => setPly((p) => Math.min(total, p + 1))} aria-label={t.navNext} title={t.navNextTitle}>▶</Button>
              <Button size="sm" onClick={() => setPly(total)} aria-label={t.navEnd} title={t.navEndTitle}>⏭</Button>
            </div>
            <div className="flex flex-wrap gap-1">
              <Button size="sm" variant="ghost" disabled={!prevMistake} onClick={() => prevMistake && setPly(prevMistake.ply)}>
                {t.prevMistake}
              </Button>
              <Button size="sm" variant="ghost" disabled={!nextMistake} onClick={() => nextMistake && setPly(nextMistake.ply)}>
                {t.nextMistake}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setFlipped((f) => !f)} title={t.flipTitle}>
                {t.flip}
              </Button>
            </div>
          </div>
          <div className="mt-3">
            <EvalGraph
              values={values}
              selected={ply}
              valueText={plyInfo ? `${plyInfo.moveNumber}${plyInfo.color === 'white' ? '.' : '...'} ${plyInfo.san}` : t.navStart}
              onSelect={setPly}
              markers={markers}
              phaseStart={review?.phaseStart}
            />
            <p className="mt-1 text-xs text-zinc-500">{t.graphHelp}</p>
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          {review && <SummaryCard review={review} game={game} />}
          <MovePanel
            ply={ply}
            move={move}
            sanFallback={plyInfo?.san}
            evalText={evalPos ? formatScore(evalPos.score, evalPos.terminal, evalPos.fen) : null}
            showBefore={showBefore}
            onToggleBefore={() => setShowBefore((v) => !v)}
            analyzing={runner.status === 'running'}
            playerColor={game.playerColor}
          />
          <MoveList parsed={parsed} review={review} ply={ply} onSelect={setPly} />
        </div>
      </div>
    </div>
  );
}

function PlayerRow({ color, name, rating, clock, isTurn }: {
  color: Color;
  name: string;
  rating?: string;
  /** Undefined for games with no clock data. Null when this ply has no recorded time. */
  clock?: number | null;
  isTurn: boolean;
}) {
  const t = useMessages(GAME);
  const l = useMessages(LABELS);
  const elo = rating?.trim();
  return (
    <div role="group" aria-label={l.color[color]} className="col-start-2 flex min-h-12 min-w-0 items-center gap-2 text-fg">
      <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-control border border-line bg-surface text-xl leading-none">
        {color === 'white' ? '♔' : '♚'}
      </span>
      <span className="truncate text-sm font-semibold" title={name}>{name}</span>
      {elo && /^\d+$/.test(elo) && <span className="shrink-0 text-xs tabular-nums text-fg-muted">({elo})</span>}
      {clock !== undefined && (
        <span className={cn(
          'ml-auto flex min-w-23 shrink-0 items-center justify-between gap-2 rounded-control border px-2.5 py-1.5 font-mono text-base font-semibold tabular-nums',
          isTurn ? 'border-accent/40 bg-accent-soft text-accent-text' : 'border-line bg-surface text-fg-muted',
        )}>
          <ClockIcon aria-hidden="true" className="size-4" />
          {clock === null ? <span title={t.clockUnavailable}>—</span> : <time dateTime={`PT${clock}S`}>{formatClock(clock)}</time>}
        </span>
      )}
    </div>
  );
}

function AnalysisBar(props: {
  status: string;
  progress: { done: number; total: number };
  error: string | null;
  storageWarning: boolean;
  hasReview: boolean;
  isPreview: boolean;
  canResume: boolean;
  settings: ReviewSettings;
  onSettings: (s: ReviewSettings) => void;
  onStart: () => void;
  onCancel: () => void;
}) {
  const t = useMessages(GAME);
  const { status, progress, error, settings } = props;
  const pct = progress.total ? Math.round((progress.done / progress.total) * 100) : 0;
  return (
    <Card className="mb-5">
      {status === 'running' ? (
        <div className="flex flex-wrap items-center gap-3">
          <Spinner className="h-5 w-5" />
          <div className="min-w-48 flex-1">
            {props.hasReview && (
              <p role="status" className="mb-1 text-sm font-medium text-accent-400">
                {props.isPreview ? t.preview : t.updating}
              </p>
            )}
            <div className="mb-1 flex justify-between gap-2 text-sm text-zinc-300">
              <span>{t.analyzing(progress.done, progress.total)}</span>
              <span className="tabular-nums">{pct}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-zinc-800" role="progressbar" aria-label={t.analysis} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-full bg-accent-500 transition-[width]" style={{ width: `${pct}%` }} />
            </div>
          </div>
          <Button size="sm" onClick={props.onCancel}>
            {t.pause}
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="text-zinc-300">
            {status === 'cancelled' && t.paused}
            {status === 'error' && <span className="text-red-300">{t.analysisError(error ?? '')}</span>}
            {status === 'done' && props.hasReview && t.done}
            {status === 'idle' && !props.hasReview && t.notAnalyzed}
          </span>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-zinc-400">
              {t.analysis}
              <select
                className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-zinc-100"
                value={presetOf(settings)}
                onChange={(e) => {
                  const p = PRESETS.find((x) => x.id === e.target.value);
                  if (p) props.onSettings({ ...settings, ...p.settings });
                }}
              >
                {PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {t[p.label]}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2 text-zinc-400" title={t.linesTitle}>
              {t.lines}
              <select
                className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-zinc-100"
                value={settings.multiPv}
                onChange={(e) => props.onSettings({ ...settings, multiPv: Number(e.target.value) })}
              >
                {[1, 2, 3].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <Button size="sm" variant="primary" onClick={props.onStart}>
              {props.canResume ? t.resume : props.hasReview ? t.reanalyze : t.analyze}
            </Button>
          </div>
        </div>
      )}
      {props.storageWarning && (
        <p className="mt-2 text-xs text-amber-300">{t.storageFull}</p>
      )}
    </Card>
  );
}

function SummaryCard({ review, game }: { review: GameReview; game: StoredGame }) {
  const t = useMessages(GAME);
  const l = useMessages(LABELS);
  const locale = useLocale();
  const sides = [
    { color: 'white' as const, name: playerName(game.white, locale), acc: review.accuracy.white },
    { color: 'black' as const, name: playerName(game.black, locale), acc: review.accuracy.black },
  ];
  return (
    <Card title={t.summary}>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-zinc-400">
            <th className="pb-2 text-left font-normal" />
            {sides.map((s) => (
              <th key={s.color} className={cn('pb-2 text-right font-medium', game.playerColor === s.color && 'text-accent-300')}>
                <span className="mr-1">{s.color === 'white' ? '○' : '●'}</span>
                <span className="inline-block max-w-32 truncate align-bottom">{s.name}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr className="border-t border-zinc-800">
            <td className="py-1.5 text-zinc-300">{t.accuracy}</td>
            {sides.map((s) => (
              <td key={s.color} className="py-1.5 text-right text-lg font-semibold tabular-nums">
                {percent(s.acc, 1, locale)}
              </td>
            ))}
          </tr>
          {MOVE_CLASSES.filter((c) => c !== 'forced' || review.counts.white.forced + review.counts.black.forced > 0).map((c) => (
            <tr key={c} className="border-t border-zinc-800/60" data-testid={`summary-${c}`}>
              <td className="py-1" title={l.classHelp[c]}>
                <ClassIcon cls={c} className="mr-2" />
                <span className="text-zinc-300">{l.classLabel[c]}</span>
              </td>
              {sides.map((s) => (
                <td
                  key={s.color}
                  className="py-1 text-right tabular-nums text-zinc-200"
                  style={review.counts[s.color][c] > 0 ? { color: CLASS_TEXT[c] } : undefined}
                >
                  {review.counts[s.color][c]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function MovePanel(props: {
  ply: number;
  move: MoveReview | undefined;
  sanFallback: string | undefined;
  evalText: string | null;
  showBefore: boolean;
  onToggleBefore: () => void;
  analyzing: boolean;
  /** Side the user played (null: unknown); the "train this theme" link shows on the user's own mistakes. */
  playerColor: StoredGame['playerColor'];
}) {
  const t = useMessages(GAME);
  const c = useMessages(COMMON);
  const l = useMessages(LABELS);
  const locale = useLocale();
  const { ply, move } = props;
  if (ply === 0) {
    return (
      <Card title={t.move}>
        <p className="text-sm text-zinc-400">{t.startPosition}</p>
        {props.evalText && <p className="mt-1 text-sm text-zinc-300">{t.evaluation(props.evalText)}</p>}
      </Card>
    );
  }
  if (!move) {
    return (
      <Card title={t.move}>
        <p className="text-sm text-zinc-300">
          {props.sanFallback ? fig(props.sanFallback) : null}{' '}
          <span className="text-zinc-500">{props.analyzing ? t.waiting : t.noAnalysis}</span>
        </p>
        {props.evalText && <p className="mt-1 text-sm text-zinc-300">{t.evaluation(props.evalText)}</p>}
      </Card>
    );
  }
  const explanation = renderReasons(move.reasons, locale);
  const label = `${move.moveNumber}${move.color === 'white' ? '.' : '...'} ${fig(move.san)}`;
  const color = CLASS_COLOR[move.classification];
  const bad = isMistakeMove(move);
  const theme = bad && (props.playerColor === null || props.playerColor === move.color) ? themeForMistake(move) : null;
  return (
    <Card
      title={t.move}
      actions={
        <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-xs text-zinc-400">{l.phase[move.phase]}</span>
      }
    >
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-xl font-semibold">{label}</span>
        <span
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-sm font-semibold"
          style={{ backgroundColor: color, color: 'var(--zz-class-fg)' }}
          data-testid="move-class"
          title={l.classHelp[move.classification]}
        >
          <ClassGlyph cls={move.classification} />
          <span>{l.classSentence[move.classification](fig(move.san))}</span>
        </span>
        {move.missedMate !== null && (
          <span className="rounded-md bg-red-500/20 px-2 py-0.5 text-sm font-medium text-red-300">
            {t.missedMate(move.missedMate)}
          </span>
        )}
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
        <dt className="text-zinc-400">{t.evalBeforeAfter}</dt>
        <dd className="text-right tabular-nums">
          {formatScore(move.evalBefore)} → {formatScore(move.evalAfter, move.terminalAfter, move.fenAfter)}
        </dd>
        <dt className="text-zinc-400">{t.winChance}</dt>
        <dd className="text-right tabular-nums">
          {percent(move.winBefore, 0, locale)} → {percent(move.winAfter, 0, locale)}
          {move.winLoss >= 0.5 && <span className="ml-1 text-red-300">(−{fixed(move.winLoss, 1, locale)})</span>}
        </dd>
        <dt className="text-zinc-400">{t.moveAccuracy}</dt>
        <dd className="text-right tabular-nums">{percent(move.accuracy, 0, locale)}</dd>
      </dl>
      {explanation.length > 0 && (
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-zinc-200">
          {explanation.map((line) => (
            <li key={line}>{fig(line)}</li>
          ))}
        </ul>
      )}
      {!playedBest(move) && move.bestLineSan.length > 0 && (
        <div className="mt-3 rounded-lg border border-emerald-900/60 bg-emerald-950/10 p-2 text-sm">
          <span className="text-emerald-300">{t.bestLine}</span>
          <span className="font-mono text-zinc-200">{figLine(move.fenBefore, move.bestLineSan)}</span>
        </div>
      )}
      {bad && move.replyLineSan.length > 0 && (
        <div className="mt-2 rounded-lg border border-red-900/50 bg-red-950/10 p-2 text-sm">
          <span className="text-red-300">{t.after(fig(move.san))}</span>
          <span className="font-mono text-zinc-200">{figLine(move.fenAfter, move.replyLineSan)}</span>
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {!playedBest(move) && (
          <Button size="sm" variant={props.showBefore ? 'primary' : 'secondary'} onClick={props.onToggleBefore}>
            {props.showBefore ? t.showAfter : t.showBefore}
          </Button>
        )}
        <LinkButton to={paths.analysis({ fen: move.fenBefore })}>{c.analyzeOnBoard}</LinkButton>
        {theme && <LinkButton to={tacticsThemeUrl(theme)}>{t.trainTheme(themeLabel(theme, locale))}</LinkButton>}
      </div>
    </Card>
  );
}

function MoveList({ parsed, review, ply, onSelect }: { parsed: ParsedGame; review: GameReview | null; ply: number; onSelect: (p: number) => void }) {
  const t = useMessages(GAME);
  const l = useMessages(LABELS);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const list = ref.current;
    if (!list) return;
    if (ply === 0) {
      list.scrollTop = 0;
      return;
    }
    const selected = list.querySelector<HTMLElement>('[aria-current="step"]');
    if (!selected) return;
    const bounds = selected.getBoundingClientRect();
    const top = list.getBoundingClientRect().top + list.clientTop;
    const bottom = top + list.clientHeight;
    // Only scroll the move list. scrollIntoView also moves the page to the list.
    if (bounds.top < top) list.scrollTop += bounds.top - top;
    else if (bounds.bottom > bottom) list.scrollTop += bounds.bottom - bottom;
  }, [ply]);

  const byNumber = new Map<number, { no: number; white?: number; black?: number }>();
  for (const p of parsed.plies) {
    const row = byNumber.get(p.moveNumber) ?? { no: p.moveNumber };
    row[p.color] = p.ply;
    byNumber.set(p.moveNumber, row);
  }
  const rows = [...byNumber.values()];

  const cell = (n: number | undefined) => {
    if (n === undefined) return <span />;
    const info = parsed.plies[n - 1];
    const m = review?.moves[n - 1];
    const cls = m?.classification;
    const showSymbol = cls && cls !== 'good';
    return (
      <button
        type="button"
        aria-current={ply === n ? 'step' : undefined}
        onClick={() => onSelect(n)}
        className={cn(
          'flex items-center justify-between gap-1 rounded px-2 py-1 text-left font-mono text-sm hover:bg-zinc-800',
          ply === n && 'bg-zinc-700 text-fg',
        )}
      >
        <span>{fig(info.san)}</span>
        {showSymbol && (
          <span
            className="text-xs font-bold"
            style={{ color: CLASS_TEXT[cls] }}
            role="img"
            title={l.classLabel[cls]}
            aria-label={l.classLabel[cls]}
            data-class={cls}
          >
            <ClassGlyph cls={cls} />
          </span>
        )}
      </button>
    );
  };

  return (
    <Card title={t.moves}>
      <div ref={ref} role="region" aria-label={t.moves} className="max-h-80 overflow-y-auto pr-1">
        <div className="grid grid-cols-[2.5rem_1fr_1fr] gap-x-1 gap-y-0.5">
          {rows.map((r) => (
            <div key={`${r.no}-${r.white ?? 'b'}`} className="contents">
              <span className="py-1 text-right text-sm text-zinc-500">{r.no}.</span>
              {cell(r.white)}
              {cell(r.black)}
            </div>
          ))}
        </div>
      </div>
      <ClassLegend />
    </Card>
  );
}

