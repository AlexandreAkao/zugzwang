import { Card, EmptyState, LinkButton } from '../../components/ui/index.ts';
import { useLocale, useMessages } from '../../i18n/index.ts';
import { paths } from '../../lib/paths.ts';
import { emptyReason, weaknessText } from '../review/insights.ts';
import { INSIGHTS } from '../review/messages.ts';
import { PhaseBar } from '../review/PhaseBar.tsx';
import type { ReviewSummary } from '../review/summary.ts';
import { homeMessages } from './messages.ts';

/** The main weakness and the serious errors per phase, or where to get them from. */
export function WeaknessCard({ review, hasGames }: { review: ReviewSummary; hasGames: boolean }) {
  const { weakness: m, recent } = useMessages(homeMessages);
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
        <NothingCounted review={review} />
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

/** Every reviewed game lacks the user's colour or is against the bot, so nothing could be counted. */
function NothingCounted({ review }: { review: ReviewSummary }) {
  const t = useMessages(INSIGHTS);
  const { recent } = useMessages(homeMessages);
  return review.gamesWithoutColor === 0 ? (
    <EmptyState
      bare
      title={t.onlyBot}
      description={t.onlyBotHelp}
      action={
        <LinkButton to={paths.reviewImport()} size="sm">
          {recent.import}
        </LinkButton>
      }
    />
  ) : (
    <EmptyState
      bare
      title={t[emptyReason(review)]}
      description={t.withoutColor(review.gamesWithoutColor)}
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
            <PhaseBar phase={p.phase} seriousPer100={p.seriousPer100} max={maxPhase} />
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
