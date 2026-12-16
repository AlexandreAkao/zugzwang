import { Card, EmptyState, LinkButton, ProgressBar } from '../../components/ui/index.ts';
import { useLocale, useMessages } from '../../i18n/index.ts';
import { paths } from '../../lib/paths.ts';
import { fixed } from '../review/format.ts';
import { weaknessText } from '../review/insights.ts';
import { LABELS } from '../review/labels.ts';
import { INSIGHTS } from '../review/messages.ts';
import type { ReviewSummary } from '../review/summary.ts';
import { homeMessages } from './messages.ts';

/** The main weakness and the serious errors per phase, or where to get them from. */
export function WeaknessCard({ review, hasGames }: { review: ReviewSummary; hasGames: boolean }) {
  const m = useMessages(homeMessages).weakness;
  const recent = useMessages(homeMessages).recent;
  const reviewed = review.gamesReviewed > 0;
  return (
    <Card
      title={m.title}
      actions={
        reviewed ? (
          <LinkButton to={paths.reviewMistakes()} variant="link">
            {m.details}
          </LinkButton>
        ) : undefined
      }
    >
      {reviewed && review.seriousPerGame === null ? (
        <WithoutColor count={review.gamesWithoutColor} />
      ) : reviewed ? (
        <WeaknessBody review={review} />
      ) : (
        <EmptyState
          bare
          title={m.emptyTitle}
          description={hasGames ? m.emptyReview : m.emptyImport}
          action={
            hasGames ? (
              <LinkButton to={paths.review()} size="sm">
                {m.games}
              </LinkButton>
            ) : (
              <LinkButton to={paths.reviewImport()} size="sm">
                {recent.import}
              </LinkButton>
            )
          }
        />
      )}
    </Card>
  );
}

/** Every reviewed game lacks the user's colour, so nothing could be counted. */
function WithoutColor({ count }: { count: number }) {
  const t = useMessages(INSIGHTS);
  return (
    <EmptyState
      bare
      title={t.none}
      description={t.withoutColor(count)}
      action={
        <LinkButton to={paths.review()} size="sm">
          {t.setInGames}
        </LinkButton>
      }
    />
  );
}

function WeaknessBody({ review }: { review: ReviewSummary }) {
  const m = useMessages(homeMessages).weakness;
  const t = useMessages(INSIGHTS);
  const l = useMessages(LABELS);
  const locale = useLocale();
  const { weakness, byPhase } = review;
  const maxPhase = Math.max(...byPhase.map((p) => p.seriousPer100 ?? 0), 0.01);
  return (
    <div className="flex flex-col gap-4">
      {weakness ? (
        <p className="text-reading font-semibold">{weaknessText(weakness, locale)}</p>
      ) : (
        <p className="text-fg-muted">{m.none}</p>
      )}
      <ul className="flex flex-col gap-3">
        {byPhase.map((p) => (
          <li key={p.phase}>
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <span className="font-medium">{l.phase[p.phase]}</span>
              <span className="text-right text-fg-muted tabular-nums">
                {p.seriousPer100 === null ? t.noMoves : t.seriousPer100(fixed(p.seriousPer100, 1, locale))}
              </span>
            </div>
            <ProgressBar size="sm" tone="danger" value={p.seriousPer100 ?? 0} max={maxPhase} aria-label={l.phase[p.phase]} />
          </li>
        ))}
      </ul>
      {weakness && review.weaknessDrills > 0 && (
        <div>
          <LinkButton to={paths.reviewTrain({ phase: weakness.phase })} size="sm">
            {m.train}
          </LinkButton>
        </div>
      )}
    </div>
  );
}
