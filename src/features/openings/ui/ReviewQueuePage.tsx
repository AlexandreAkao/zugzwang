import { useState } from 'react';
import { paths } from '../../../lib/paths.ts';
import { Button, Card, CheckIcon, EmptyState, LinkButton, OpeningsIcon, PageHeader, TacticsIcon } from '../../../components/ui.tsx';
import { tx, useLocale, useMessages } from '../../../i18n/index.ts';
import { OPENINGS, getOpening } from '../data/index.ts';
import { openingsMessages } from '../messages.ts';
import { boxLabel, shortDate } from '../model/format.ts';
import { dueLines } from '../model/stats.ts';
import type { OpeningLine } from '../model/types.ts';
import { todayISO, useProgress } from '../progressStore.ts';
import { SideBadge } from './common.tsx';
import TrainerSession from './TrainerSession.tsx';
import { dMoves, dText } from './notation.ts';

export default function ReviewQueuePage() {
  const progress = useProgress();
  const today = todayISO();
  const due = dueLines(OPENINGS, progress, today);
  const [queue, setQueue] = useState<OpeningLine[] | null>(null);
  const locale = useLocale();
  const { common, review: m } = useMessages(openingsMessages);

  if (queue && queue.length > 0) {
    return (
      <div>
        <PageHeader
          title={m.sessionTitle}
          subtitle={m.inQueue(queue.length)}
          backTo={paths.openings()}
          backLabel={common.allOpenings}
        />
        <TrainerSession
          initialLine={queue[0]}
          pickNext={(previous) => {
            const i = queue.findIndex((l) => l.id === previous.id);
            return queue[i + 1] ?? null;
          }}
          exitLabel={m.backToQueue}
          onExit={() => setQueue(null)}
          finishedMessage={m.finished}
        />
      </div>
    );
  }

  const groups = OPENINGS.map((o) => ({ opening: o, lines: due.filter((l) => l.openingId === o.id) })).filter((g) => g.lines.length > 0);

  return (
    <div>
      <PageHeader
        title={m.title}
        subtitle={m.subtitle}
        backTo={paths.openings()}
        backLabel={common.allOpenings}
        actions={
          due.length > 0 ? (
            <Button variant="primary" icon={TacticsIcon} onClick={() => setQueue(due)}>
              {m.reviewN(due.length)}
            </Button>
          ) : undefined
        }
      />
      {groups.length === 0 ? (
        <EmptyState
          icon={CheckIcon}
          title={m.nothingDue}
          titleAs="h2"
          action={
            <LinkButton to={paths.openings()} variant="primary" icon={OpeningsIcon}>
              {m.pickOpening}
            </LinkButton>
          }
        />
      ) : (
        <div className="flex flex-col gap-4">
          {groups.map(({ opening, lines }) => (
            <Card
              key={opening.id}
              title={
                <span className="flex flex-wrap items-center gap-2">
                  {tx(opening.name, locale)} <SideBadge side={opening.side} />
                </span>
              }
            >
              <ul className="divide-y divide-line">
                {lines.map((l) => {
                  const p = progress[l.id];
                  return (
                    <li key={l.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-3 first:pt-0 last:pb-0">
                      <span className="font-medium text-fg">{dText(l.name, locale)}</span>
                      <span className="text-sm text-fg-muted tabular-nums">{dMoves(getOpening(l.openingId)!, l.sans)}</span>
                      <span className="ml-auto text-sm text-fg-muted">
                        {boxLabel(p.box, locale)} · {p.due < today ? m.overdueSince(shortDate(p.due, locale)) : m.today}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
