import { Link } from 'react-router-dom';
import { Card, ImportIcon, LinkButton, OpeningsIcon, PlayIcon, type LucideIcon } from '../../components/ui/index.ts';
import { useMessages } from '../../i18n/index.ts';
import { paths } from '../../lib/paths.ts';
import { homeMessages } from './messages.ts';
import { firstQueue, isFirstVisit, queuePath, type TodayData, type TrainingQueue } from './today.ts';

/** The day's training queues, or where to begin on a first visit. */
export function TrainingCard({ data }: { data: TodayData }) {
  return isFirstVisit(data) ? <StartHere /> : <TodayTraining data={data} />;
}

function TodayTraining({ data }: { data: TodayData }) {
  const m = useMessages(homeMessages).training;
  const rows: { queue: TrainingQueue; label: string; count?: number; value?: string }[] = [
    { queue: 'openings', label: m.openings, count: data.openings.dueForReview },
    { queue: 'drills', label: m.drills, count: data.review.mistakesToDrill },
    { queue: 'tactics', label: m.tactics, value: m.tacticsValue(data.tactics.rating, data.tactics.streak) },
  ];
  return (
    <Card title={m.title} className="border-l-[3px] border-l-accent">
      <ul className="divide-y divide-line">
        {rows.map((r) => (
          <li key={r.queue}>
            <Link
              to={queuePath(r.queue)}
              className="-mx-2 flex items-center justify-between gap-3 rounded-control px-2 py-2 transition-colors duration-150 hover:bg-surface-2"
            >
              <span className="text-fg">{r.label}</span>
              {r.count === 0 ? (
                <span className="text-fg-muted">{m.upToDate}</span>
              ) : (
                <span className="font-semibold tabular-nums text-fg">{r.value ?? r.count}</span>
              )}
            </Link>
          </li>
        ))}
      </ul>
      <LinkButton to={queuePath(firstQueue(data))} variant="primary" className="mt-4">
        {m.start}
      </LinkButton>
    </Card>
  );
}

function StartHere() {
  const m = useMessages(homeMessages).startHere;
  const steps: { key: 'import' | 'play' | 'learn'; to: string; icon: LucideIcon }[] = [
    { key: 'import', to: paths.reviewImport(), icon: ImportIcon },
    { key: 'play', to: paths.play(), icon: PlayIcon },
    { key: 'learn', to: paths.openings(), icon: OpeningsIcon },
  ];
  return (
    <Card title={m.title}>
      <div className="grid gap-4 sm:grid-cols-3">
        {steps.map(({ key, to, icon: Icon }) => (
          <div key={key}>
            <Icon size={20} aria-hidden="true" className="text-accent-text" />
            <Link to={to} className="mt-2 block font-semibold text-fg hover:text-accent-text">
              {m[key].title}
            </Link>
            <p className="mt-1 text-fg-muted">{m[key].text}</p>
          </div>
        ))}
      </div>
    </Card>
  );
}
