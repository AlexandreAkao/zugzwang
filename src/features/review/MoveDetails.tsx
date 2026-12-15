import { AnalyzeIcon, Badge, Button, FeedbackBox, LinkButton } from '../../components/ui.tsx';
import { useLocale, useMessages } from '../../i18n/index.ts';
import { paths } from '../../lib/paths.ts';
import { tacticsThemeUrl, themeLabel } from '../tactics/themes.ts';
import { isMistakeMove } from './analyze.ts';
import { formatScore } from './classify.ts';
import { renderReasons } from './explain.ts';
import { fig, figLine, fixed, moveLabel, percent, playedBest } from './format.ts';
import { LABELS } from './labels.ts';
import { COMMON, GAME } from './messages.ts';
import { themeForMistake } from './training.ts';
import type { Color, MoveReview } from './types.ts';
import { ClassBadge } from './ui.tsx';

/** The Lance section: everything about the selected move. The workspace gives it its card or tab. */
export function MoveDetails(props: {
  ply: number;
  move: MoveReview | undefined;
  /** SAN of the selected move, shown while it has no review. */
  san: string | undefined;
  evalText: string | null;
  showBefore: boolean;
  onToggleBefore: () => void;
  analyzing: boolean;
  /** Side the user played (null: unknown); the "train this theme" link shows on the user's own mistakes. */
  playerColor: Color | null;
}) {
  const t = useMessages(GAME);
  const c = useMessages(COMMON);
  const l = useMessages(LABELS);
  const locale = useLocale();
  const { ply, move } = props;
  const evaluation = props.evalText && <p className="text-sm text-fg">{t.evaluation(props.evalText)}</p>;

  if (ply === 0 || !move) {
    return (
      <div className="flex flex-col gap-1">
        {ply === 0 ? (
          <p className="text-sm text-fg-muted">{t.startPosition}</p>
        ) : (
          <p className="text-sm">
            {props.san && <span className="mr-2 font-semibold text-fg tabular-nums">{fig(props.san)}</span>}
            <span className="text-fg-muted">{props.analyzing ? t.waiting : t.noAnalysis}</span>
          </p>
        )}
        {evaluation}
      </div>
    );
  }

  const reasons = renderReasons(move.reasons, locale);
  const bad = isMistakeMove(move);
  const best = playedBest(move);
  const theme = bad && (props.playerColor === null || props.playerColor === move.color) ? themeForMistake(move) : null;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[15px] font-semibold text-fg tabular-nums">{moveLabel(move, fig(move.san))}</span>
        <ClassBadge cls={move.classification} />
        <Badge size="sm">{l.phase[move.phase]}</Badge>
        {move.missedMate !== null && (
          <Badge size="sm" tone="danger">
            {t.missedMate(move.missedMate)}
          </Badge>
        )}
      </div>
      {reasons.length > 0 && (
        <ul className="list-disc space-y-1 pl-5 text-sm text-fg">
          {reasons.map((line) => (
            <li key={line}>{fig(line)}</li>
          ))}
        </ul>
      )}
      <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 text-sm">
        <dt className="text-fg-muted">{t.evalBeforeAfter}</dt>
        <dd className="text-right text-fg tabular-nums">
          {formatScore(move.evalBefore)} → {formatScore(move.evalAfter, move.terminalAfter, move.fenAfter)}
        </dd>
        <dt className="text-fg-muted">{t.winChance}</dt>
        <dd className="text-right text-fg tabular-nums">
          {percent(move.winBefore, 0, locale)} → {percent(move.winAfter, 0, locale)}
          {move.winLoss >= 0.5 && <span className="ml-1 text-danger-text">(−{fixed(move.winLoss, 1, locale)})</span>}
        </dd>
        <dt className="text-fg-muted">{t.moveAccuracy}</dt>
        <dd className="text-right text-fg tabular-nums">{percent(move.accuracy, 0, locale)}</dd>
      </dl>
      {!best && move.bestLineSan.length > 0 && (
        <FeedbackBox tone="success" title={t.bestLine}>
          <p className="text-fg tabular-nums">{figLine(move.fenBefore, move.bestLineSan)}</p>
        </FeedbackBox>
      )}
      {bad && move.replyLineSan.length > 0 && (
        <FeedbackBox tone="danger" title={t.after(fig(move.san))}>
          <p className="text-fg tabular-nums">{figLine(move.fenAfter, move.replyLineSan)}</p>
        </FeedbackBox>
      )}
      <div className="flex flex-wrap gap-2">
        {!best && (
          <Button
            size="sm"
            variant={props.showBefore ? 'primary' : 'secondary'}
            aria-pressed={props.showBefore}
            onClick={props.onToggleBefore}
          >
            {t.showBefore}
          </Button>
        )}
        <LinkButton to={paths.analysis({ fen: move.fenBefore })} variant="ghost" size="sm" icon={AnalyzeIcon}>
          {c.analyzeOnBoard}
        </LinkButton>
        {theme && (
          <LinkButton to={tacticsThemeUrl(theme)} variant="ghost" size="sm">
            {t.trainTheme(themeLabel(theme, locale))}
          </LinkButton>
        )}
      </div>
    </div>
  );
}
