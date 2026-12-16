import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Board, type BoardArrow } from '../../components/Board.tsx';
import { BoardWorkspace, type WorkspaceSection } from '../../components/BoardWorkspace.tsx';
import { PAGE_ROWS } from '../../components/boardLayout.ts';
import { BOARD_ARROW } from '../../components/boardTheme.ts';
import { EvalBar } from '../../components/EvalBar.tsx';
import {
  Button,
  FeedbackBox,
  FirstIcon,
  FlipIcon,
  IconButton,
  LastIcon,
  LinkButton,
  NextIcon,
  PageHeader,
  PrevIcon,
  type FeedbackBoxProps,
} from '../../components/ui.tsx';
import { ClockIcon } from '../../components/ui/icons.ts';
import { useLocale, useMessages } from '../../i18n/index.ts';
import { cn } from '../../lib/cn.ts';
import { displaySan } from '../../lib/chess.ts';
import { getGame, type StoredGame } from '../../lib/games.ts';
import { playMoveSound } from '../../lib/moveSound.ts';
import { ownsKeys } from '../../lib/ownsKeys.ts';
import { QUERY, paths } from '../../lib/paths.ts';
import { AnalysisStrip } from './AnalysisStrip.tsx';
import { isMistakeMove } from './analyze.ts';
import { ClassGlyph } from './ClassGlyph.tsx';
import { fenTurn, formatScore, opposite, positionWhiteWin, ratedWhiteWin } from './classify.ts';
import { formatClock, replayClocks } from './clocks.ts';
import { EvalGraph, type GraphMarker } from './EvalGraph.tsx';
import { renderReasons } from './explain.ts';
import { asSentence, fig, formatDate, gameTitle, moveLabel, playedBest, playerName } from './format.ts';
import { CLASS_COLOR, hasCompactGlyph, LABELS } from './labels.ts';
import { COMMON, GAME } from './messages.ts';
import { MoveDetails } from './MoveDetails.tsx';
import { displayOpening } from './openings.ts';
import { parseGame, type ParsedGame } from './pgn.ts';
import { gameCurve } from './ratingCurve.ts';
import { ReviewMoveList } from './ReviewMoveList.tsx';
import { ReviewSummary } from './ReviewSummary.tsx';
import { loadSettings, saveSettings } from './store.ts';
import type { Color, MoveClass, MoveReview, ReviewSettings } from './types.ts';
import { ResultBadge } from './ui.tsx';
import { analysisStripShown, useReviewRunner } from './useReviewRunner.ts';

/** Moves marked on the eval graph (chess.com marks the key moments). */
const GRAPH_CLASSES: MoveClass[] = ['brilliant', 'great', 'miss', 'mistake', 'blunder'];

const CLASS_TONE: Record<MoveClass, FeedbackBoxProps['tone']> = {
  brilliant: 'success',
  great: 'success',
  best: 'success',
  excellent: 'success',
  good: 'neutral',
  book: 'neutral',
  forced: 'neutral',
  inaccuracy: 'warning',
  mistake: 'danger',
  miss: 'danger',
  blunder: 'danger',
};

/** The verdict's tone: a move that missed or allowed a mate is never good news. */
function verdictTone(move: MoveReview): FeedbackBoxProps['tone'] {
  const tone = CLASS_TONE[move.classification];
  return isMistakeMove(move) && (tone === 'success' || tone === 'neutral') ? 'warning' : tone;
}

// Room for two lines of text on phones and one on desktop, so the controls under it stay put.
const VERDICT_HEIGHT = 'min-h-[79px] lg:min-h-[58px]';

type Section = 'move' | 'moves' | 'summary';

export default function GameReviewView() {
  const { id = '' } = useParams();
  const game = useMemo(() => getGame(id), [id]);
  if (!game) return <ReviewError kind="notFound" />;
  return <GameReview key={game.id} game={game} />;
}

function ReviewError({ kind }: { kind: 'notFound' | 'pgnUnreadable' }) {
  const t = useMessages(GAME);
  const c = useMessages(COMMON);
  return (
    <PageHeader
      title={t[kind]}
      backTo={paths.review()}
      backLabel={c.myGames}
      subtitle={kind === 'notFound' ? t.notFoundHelp : t.pgnUnreadableHelp}
    />
  );
}

function GameReview({ game: savedGame }: { game: StoredGame }) {
  // The opening the review detects is saved to the game; the header shows it without a reload.
  const [game, setGame] = useState(savedGame);
  const showOpening = useCallback((opening: string) => setGame((g) => ({ ...g, opening })), []);
  const t = useMessages(GAME);
  const c = useMessages(COMMON);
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
  const runner = useReviewRunner(game, parsed, settings, showOpening);
  const [searchParams] = useSearchParams();
  const total = parsed ? parsed.plies.length : 0;
  const [ply, setPly] = useState(() => {
    const q = Number(searchParams.get(QUERY.ply));
    return Number.isInteger(q) && q >= 0 ? Math.min(q, total) : 0;
  });
  const [flipped, setFlipped] = useState(false);
  const [showBefore, setShowBefore] = useState(false);
  const [section, setSection] = useState<Section>('move');
  const move: MoveReview | undefined = runner.review && ply > 0 ? runner.review.moves[ply - 1] : undefined;
  // The before view only applies where its toggle shows: a reviewed move that was not the best one.
  // The preference itself stays, so the next such move opens in the before view again.
  const before = showBefore && !!move && !playedBest(move);
  const shownPly = before ? ply - 1 : ply;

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

  // Keyboard shortcuts, only where no control owns the key; a key with nothing to do is left alone.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || ownsKeys(e.target)) return;
      if (e.key === 'f' || e.key === 'F') {
        setFlipped((f) => !f);
        e.preventDefault();
        return;
      }
      const to =
        e.key === 'ArrowLeft' ? ply - 1
        : e.key === 'ArrowRight' ? ply + 1
        : e.key === 'Home' ? 0
        : e.key === 'End' ? total
        : null;
      if (to === null || to < 0 || to > total || to === ply) return;
      setPly(to);
      e.preventDefault();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ply, total]);

  if (!parsed) return <ReviewError kind="pgnUnreadable" />;

  const positions = review?.evals ?? runner.partial;
  // Before the review is done the graph already follows the curve the headers give.
  const curve = review ? review.curve : gameCurve(parsed.headers);
  const values = review
    ? review.graphWins
    : parsed.fens.map((_, i) => {
        const pos = positions[i];
        return pos ? (curve.rated ? ratedWhiteWin(pos, curve.average) : positionWhiteWin(pos)) : null;
      });
  const plyInfo = ply > 0 ? parsed.plies[ply - 1] : undefined;
  const fen = parsed.fens[shownPly];
  const evalPos = positions[shownPly];
  const orientation = (game.playerColor === 'black') !== flipped ? 'black' : 'white';
  // Nobody is to move once a finished game's last move is on the board.
  const turnAt = (p: number): Color | null => (p === total && game.result !== '*' ? null : fenTurn(parsed.fens[p]));
  const turn = turnAt(shownPly);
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
    if (isMistakeMove(move) || before) arrows.push({ from: move.from, to: move.to, color: CLASS_COLOR[move.classification] });
    if (move.bestMove && !playedBest(move)) {
      arrows.push({ from: move.bestMove.slice(0, 2), to: move.bestMove.slice(2, 4), color: BOARD_ARROW.success });
    }
  }
  const badge =
    move && plyInfo && !before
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
          label: `${moveLabel(m, fig(m.san))} — ${l.classLabel[m.classification]}`,
        }))
    : [];

  const mine = (m: MoveReview) => !game.playerColor || m.color === game.playerColor;
  const nextMistake = review?.moves.find((m) => m.ply > ply && isMistakeMove(m) && mine(m));
  const prevMistake = review ? [...review.moves].reverse().find((m) => m.ply < ply && isMistakeMove(m) && mine(m)) : undefined;

  function changeSettings(next: ReviewSettings) {
    setSettings(next);
    saveSettings(next);
  }

  // The verdict on the selected move: figurines on screen, plain SAN for screen readers.
  const reason = move && (renderReasons(move.reasons, locale)[0] ?? l.classHelp[move.classification]);
  let feedback: ReactNode;
  let verdict: string;
  if (!plyInfo) {
    feedback = <FeedbackBox tone="neutral" className={VERDICT_HEIGHT}>{t.startPosition}</FeedbackBox>;
    verdict = asSentence(t.navStart);
  } else if (move && reason) {
    const cls = move.classification;
    feedback = (
      <FeedbackBox
        tone={verdictTone(move)}
        className={VERDICT_HEIGHT}
        title={
          <span data-testid="move-class" className="inline-flex items-center gap-1.5 tabular-nums">
            <ClassGlyph cls={cls} />
            <span>{l.classSentence[cls](displaySan(move.san))}</span>
          </span>
        }
      >
        <p className="tabular-nums">{fig(reason)}</p>
      </FeedbackBox>
    );
    verdict = `${asSentence(l.classSentence[cls](move.san))} ${asSentence(reason)}`;
  } else {
    feedback = (
      <FeedbackBox tone="neutral" className={VERDICT_HEIGHT} title={<span className="tabular-nums">{displaySan(plyInfo.san)}</span>}>
        {runner.status === 'running' ? t.waiting : t.noAnalysis}
      </FeedbackBox>
    );
    verdict = asSentence(plyInfo.san);
  }
  const turnAfter = turnAt(ply);
  const announcement = turnAfter ? `${verdict} ${t.turn[turnAfter]}` : verdict;

  const controls = (
    <>
      <IconButton icon={FirstIcon} aria-label={t.navStart} title={t.navStartTitle} variant="secondary" onClick={() => setPly(0)} disabled={ply === 0} />
      <IconButton icon={PrevIcon} aria-label={t.navPrev} title={t.navPrevTitle} variant="secondary" onClick={() => setPly((p) => Math.max(0, p - 1))} disabled={ply === 0} />
      <IconButton icon={NextIcon} aria-label={t.navNext} title={t.navNextTitle} variant="secondary" onClick={() => setPly((p) => Math.min(total, p + 1))} disabled={ply === total} />
      <IconButton icon={LastIcon} aria-label={t.navEnd} title={t.navEndTitle} variant="secondary" onClick={() => setPly(total)} disabled={ply === total} />
      <IconButton icon={FlipIcon} aria-label={t.flip} title={t.flipTitle} aria-keyshortcuts="F" onClick={() => setFlipped((f) => !f)} />
    </>
  );

  const actions = (
    <>
      <Button size="sm" icon={PrevIcon} disabled={!prevMistake} onClick={() => prevMistake && setPly(prevMistake.ply)}>
        {t.prevMistake}
      </Button>
      <Button size="sm" variant="primary" disabled={!nextMistake} onClick={() => nextMistake && setPly(nextMistake.ply)}>
        {t.nextMistake}
        <NextIcon size={16} aria-hidden="true" />
      </Button>
      <LinkButton to={paths.analysis({ pgn: game.pgn, game: game.id })} variant="ghost" size="sm">
        {t.openInAnalysis}
      </LinkButton>
    </>
  );

  // `below` moves in the tree across the breakpoint, so it keeps no state of its own.
  const below = (
    <div className="flex flex-col gap-1">
      <EvalGraph
        values={values}
        selected={ply}
        valueText={plyInfo ? moveLabel(plyInfo, plyInfo.san) : t.navStart}
        onSelect={setPly}
        markers={markers}
        phaseStart={review?.phaseStart}
      />
      {curve.rated && <p className="text-xs text-fg-muted">{t.graphRated}</p>}
      <p className="text-xs text-fg-muted">{t.graphHelp}</p>
    </div>
  );

  const sections: WorkspaceSection<Section>[] = [
    {
      key: 'move',
      label: t.move,
      content: (
        <MoveDetails
          ply={ply}
          move={move}
          san={plyInfo?.san}
          evalText={evalPos ? formatScore(evalPos.score, evalPos.terminal, evalPos.fen) : null}
          showBefore={before}
          onToggleBefore={() => setShowBefore((v) => !v)}
          analyzing={runner.status === 'running'}
          playerColor={game.playerColor}
        />
      ),
    },
    {
      key: 'moves',
      label: t.moves,
      content: <ReviewMoveList parsed={parsed} review={review} ply={ply} shown={section === 'moves'} onSelect={setPly} />,
    },
    {
      key: 'summary',
      label: t.summary,
      content: (
        <ReviewSummary game={game} review={review} settings={settings} status={runner.status} onSettings={changeSettings} onStart={start} />
      ),
    },
  ];

  const facts = [game.playedAt ? formatDate(game.playedAt, locale) : '', game.playerColor ? t.youPlayed(l.color[game.playerColor]) : '']
    .filter(Boolean)
    .join(' · ');

  return (
    <div>
      <PageHeader
        title={gameTitle(playerName(game.white, locale), playerName(game.black, locale), game.result)}
        backTo={paths.review()}
        backLabel={c.myGames}
        subtitle={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {game.playerColor && <ResultBadge result={game.result} color={game.playerColor} />}
            {facts && <span>{facts}</span>}
            {/* Phones find the opening at the top of Resumo; the header stays short above the board. */}
            <span className="hidden lg:inline">
              {facts && '· '}
              {displayOpening(game.opening ?? null, locale)}
            </span>
          </span>
        }
      />

      <AnalysisStrip
        status={runner.status}
        progress={runner.progress}
        error={runner.error}
        storageWarning={runner.storageWarning}
        hasReview={!!review}
        isPreview={runner.isPreview}
        canResume={runner.canResume}
        onStart={start}
        onCancel={runner.cancel}
      />

      <BoardWorkspace
        board={
          <Board
            fen={fen}
            orientation={orientation}
            arrows={arrows}
            lastMove={plyInfo && !before ? { from: plyInfo.from, to: plyInfo.to } : null}
            squareBadge={badge}
          />
        }
        evalBar={<EvalBar score={evalPos ? evalPos.score : null} orientation={orientation} />}
        topPlayer={playerRow(opposite(orientation))}
        bottomPlayer={playerRow(orientation)}
        controls={controls}
        feedback={feedback}
        announcement={announcement}
        actions={actions}
        below={below}
        // The analysis strip counts only while it shows, so the controls stay in the window during an analysis.
        extraHeight={
          PAGE_ROWS.backLink + PAGE_ROWS.twoLineFeedback + (analysisStripShown(runner) ? PAGE_ROWS.analysisStrip : 0)
        }
        panelLabel={t.panel}
        sections={sections}
        active={section}
        onChange={setSection}
      />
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
    <div role="group" aria-label={l.color[color]} className="flex h-8 min-w-0 items-center gap-2 text-fg">
      <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-control border border-line bg-surface text-xl leading-none">
        {color === 'white' ? '♔' : '♚'}
      </span>
      <span className="truncate text-sm font-semibold" title={name}>{name}</span>
      {elo && /^\d+$/.test(elo) && <span className="shrink-0 text-xs tabular-nums text-fg-muted">({elo})</span>}
      {clock !== undefined && (
        <span className={cn(
          'ml-auto flex h-8 min-w-23 shrink-0 items-center justify-between gap-2 rounded-control border px-2.5 text-base font-semibold tabular-nums',
          isTurn ? 'border-accent/40 bg-accent-soft text-accent-text' : 'border-line bg-surface text-fg-muted',
        )}>
          <ClockIcon aria-hidden="true" className="size-4" />
          {clock === null ? <span title={t.clockUnavailable}>—</span> : <time dateTime={`PT${clock}S`}>{formatClock(clock)}</time>}
        </span>
      )}
    </div>
  );
}
