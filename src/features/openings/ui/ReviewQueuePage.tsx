import { useState } from 'react';
import { Link } from 'react-router-dom';
import { paths } from '../../../lib/paths.ts';
import { Button, Card, PageHeader } from '../../../components/ui.tsx';
import { tx, useLocale, useMessages } from '../../../i18n/index.ts';
import { OPENINGS, getOpening } from '../data/index.ts';
import { openingsMessages } from '../messages.ts';
import { boxLabel, shortDate } from '../model/format.ts';
import { dueLines } from '../model/stats.ts';
import type { OpeningLine } from '../model/types.ts';
import { todayISO, useProgress } from '../progressStore.ts';
import { BackLink, SideBadge } from './common.tsx';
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
        <BackLink to={paths.openings()}>{common.allOpenings}</BackLink>
        <PageHeader title={m.sessionTitle} subtitle={m.inQueue(queue.length)} />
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
      <BackLink to={paths.openings()}>{common.allOpenings}</BackLink>
      <PageHeader
        title={m.title}
        subtitle={m.subtitle}
        actions={
          due.length > 0 ? (
            <Button variant="primary" onClick={() => setQueue(due)}>
              {m.reviewN(due.length)}
            </Button>
          ) : undefined
        }
      />
      {groups.length === 0 ? (
        <Card>
          <p className="text-sm text-zinc-300">{m.nothingDue}</p>
          <Link to={paths.openings()} className="mt-2 inline-block text-sm text-accent-400 hover:underline">
            {m.pickOpening}
          </Link>
        </Card>
      ) : (
        <div className="space-y-4">
          {groups.map(({ opening, lines }) => (
            <Card
              key={opening.id}
              title={
                <span className="flex items-center gap-2 normal-case tracking-normal">
                  <span className="text-zinc-200">{tx(opening.name, locale)}</span> <SideBadge side={opening.side} />
                </span>
              }
            >
              <ul className="space-y-2">
                {lines.map((l) => {
                  const p = progress[l.id];
                  return (
                    <li key={l.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
                      <span className="text-zinc-100">{dText(l.name, locale)}</span>
                      <span className="font-mono text-xs text-zinc-500">{dMoves(getOpening(l.openingId)!, l.sans)}</span>
                      <span className="ml-auto text-xs text-zinc-400">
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
