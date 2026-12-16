import { useState } from 'react';
import { PageHeader, Stat } from '../../components/ui/index.ts';
import { useLocale, useMessages } from '../../i18n/index.ts';
import { fixed, percent } from '../review/format.ts';
import { homeMessages } from './messages.ts';
import { RecentGames } from './RecentGames.tsx';
import { TrainingCard } from './TrainingCard.tsx';
import { isFirstVisit, loadToday, todayLabel } from './today.ts';
import { WeaknessCard } from './WeaknessCard.tsx';

export default function HomePage() {
  const [data] = useState(loadToday);
  const locale = useLocale();
  const m = useMessages(homeMessages);
  const { review, tactics, games } = data;
  const serious = review.seriousPerGame;

  return (
    <div className="space-y-6">
      <PageHeader title={m.title} subtitle={todayLabel(new Date(), locale)} />

      <div className="space-y-4">
        <TrainingCard data={data} />
        {!isFirstVisit(data) && (
          <>
            <div className="grid grid-cols-3 gap-2 sm:gap-4">
              <Stat dense label={m.stats.accuracy} value={percent(review.avgAccuracy, 1, locale)} hint={m.stats.accuracyHint} />
              <Stat dense label={m.stats.rating} value={tactics.rating} hint={m.stats.streak(tactics.streak)} />
              <Stat
                dense
                label={m.stats.serious}
                value={serious === null ? '—' : fixed(serious, 1, locale)}
                hint={m.stats.seriousHint}
                tone={serious !== null && serious > 1 ? 'danger' : 'neutral'}
              />
            </div>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <RecentGames games={games} />
              <WeaknessCard review={review} hasGames={games.length > 0} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
