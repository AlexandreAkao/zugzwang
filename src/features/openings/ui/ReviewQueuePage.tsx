import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, PageHeader } from '../../../components/ui.tsx';
import { OPENINGS, getOpening } from '../data/index.ts';
import { boxLabel, formatDue } from '../model/format.ts';
import { formatMoves } from '../model/lines.ts';
import { dueLines } from '../model/stats.ts';
import type { OpeningLine } from '../model/types.ts';
import { todayISO, useProgress } from '../progressStore.ts';
import { BackLink, SideBadge } from './common.tsx';
import TrainerSession from './TrainerSession.tsx';

export default function ReviewQueuePage() {
  const progress = useProgress();
  const today = todayISO();
  const due = dueLines(OPENINGS, progress, today);
  const [queue, setQueue] = useState<OpeningLine[] | null>(null);

  if (queue && queue.length > 0) {
    return (
      <div>
        <BackLink to="/aberturas">Todas as aberturas</BackLink>
        <PageHeader title="Revisão do dia" subtitle={`${queue.length} ${queue.length === 1 ? 'linha' : 'linhas'} na fila`} />
        <TrainerSession
          initialLine={queue[0]}
          pickNext={(previous) => {
            const i = queue.findIndex((l) => l.id === previous.id);
            return queue[i + 1] ?? null;
          }}
          exitLabel="Voltar à fila"
          onExit={() => setQueue(null)}
          finishedMessage="Revisão concluída! Volte amanhã para manter as linhas frescas na memória."
        />
      </div>
    );
  }

  const groups = OPENINGS.map((o) => ({ opening: o, lines: due.filter((l) => l.openingId === o.id) })).filter((g) => g.lines.length > 0);

  return (
    <div>
      <BackLink to="/aberturas">Todas as aberturas</BackLink>
      <PageHeader
        title="Para revisar hoje"
        subtitle="Linhas que a repetição espaçada marcou para hoje. Revisar no dia certo fixa o repertório na memória."
        actions={
          due.length > 0 ? (
            <Button variant="primary" onClick={() => setQueue(due)}>
              🎯 Revisar {due.length} {due.length === 1 ? 'linha' : 'linhas'}
            </Button>
          ) : undefined
        }
      />
      {groups.length === 0 ? (
        <Card>
          <p className="text-sm text-zinc-300">Nenhuma linha pendente para hoje. 🎉</p>
          <Link to="/aberturas" className="mt-2 inline-block text-sm text-accent-400 hover:underline">
            Escolher uma abertura para treinar
          </Link>
        </Card>
      ) : (
        <div className="space-y-4">
          {groups.map(({ opening, lines }) => (
            <Card
              key={opening.id}
              title={
                <span className="flex items-center gap-2 normal-case tracking-normal">
                  <span className="text-zinc-200">{opening.name}</span> <SideBadge side={opening.side} />
                </span>
              }
            >
              <ul className="space-y-2">
                {lines.map((l) => {
                  const p = progress[l.id];
                  return (
                    <li key={l.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
                      <span className="text-zinc-100">{l.name}</span>
                      <span className="font-mono text-xs text-zinc-500">{formatMoves(getOpening(l.openingId)!, l.sans)}</span>
                      <span className="ml-auto text-xs text-zinc-400">
                        {boxLabel(p.box)} · {p.due < today ? `atrasada desde ${formatDue(p.due, p.due)}` : 'hoje'}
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
