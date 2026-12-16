import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { paths } from '../../../lib/paths.ts';
import { Board } from '../../../components/Board.tsx';
import {
  BookIcon,
  Button,
  Card,
  ChevronDownIcon,
  FirstIcon,
  IconButton,
  LastIcon,
  LinkButton,
  NextIcon,
  PageHeader,
  PrevIcon,
  ProgressBar,
  SectionTitle,
  TacticsIcon,
  requestConfirm,
} from '../../../components/ui.tsx';
import { tx, useLocale, useMessages } from '../../../i18n/index.ts';
import { getOpening } from '../data/index.ts';
import { openingsMessages } from '../messages.ts';
import { boxLabel, formatDue, lineStatus } from '../model/format.ts';
import { getLines, getVariationTree, startFenOf, type VariationNode } from '../model/lines.ts';
import { computePositions } from '../model/position.ts';
import type { ProgressMap } from '../model/srs.ts';
import { statsForLines, statsForOpening } from '../model/stats.ts';
import type { Opening, OpeningLine, Trap } from '../model/types.ts';
import { resetLines, todayISO, useProgress } from '../progressStore.ts';
import { AnalyzeLink, SideBadge, StatusBadge } from './common.tsx';
import NotFound from './NotFound.tsx';
import { dMoves, dText, dVariationLabel } from './notation.ts';

/** The parts of the left card: one card, split by dividers instead of three boxes. */
const PART = 'py-4 first:pt-0 last:pb-0';

export default function OpeningDetailPage() {
  const { openingId = '' } = useParams();
  const opening = getOpening(openingId);
  const progress = useProgress();
  if (!opening) return <NotFound />;
  return <Detail opening={opening} progress={progress} />;
}

function Detail({ opening, progress }: { opening: Opening; progress: ProgressMap }) {
  const locale = useLocale();
  const { common, detail: m } = useMessages(openingsMessages);
  const name = tx(opening.name, locale);
  const today = todayISO();
  const stats = statsForOpening(opening, progress, today);
  const variations = getVariationTree(opening);
  const linesById = new Map(getLines(opening).map((l) => [l.id, l]));

  async function reset() {
    const ok = await requestConfirm({
      title: m.resetProgress,
      description: m.confirmReset(name),
      confirmLabel: m.resetProgress,
      tone: 'danger',
    });
    if (ok) resetLines([...linesById.keys()]);
  }

  return (
    <div>
      <PageHeader
        title={name}
        backTo={paths.openings()}
        backLabel={common.allOpenings}
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-2">
            <SideBadge side={opening.side} /> {m.subtitle(opening.name.en, opening.eco)}
          </span>
        }
        actions={
          <>
            <LinkButton to={paths.openingStudy(opening.id)} icon={BookIcon}>
              {common.study}
            </LinkButton>
            <LinkButton to={paths.openingTrain(opening.id)} variant="primary" icon={TacticsIcon}>
              {common.train}
            </LinkButton>
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr] lg:items-start">
        <Card>
          <div className="divide-y divide-line">
            <section className={PART}>
              <SectionTitle className="mb-2">{m.about}</SectionTitle>
              <p className="text-reading text-fg">{dText(opening.description, locale)}</p>
              <div className="mt-4">
                <div className="mb-1.5 flex justify-between gap-2 text-sm text-fg-muted">
                  <span>{m.linesLearned}</span>
                  <span className="tabular-nums">
                    {stats.learned}/{stats.total}
                    {stats.due > 0 && m.due(stats.due)}
                  </span>
                </div>
                <ProgressBar value={stats.learned} max={stats.total} aria-label={common.progress} size="sm" />
              </div>
            </section>
            <section className={PART}>
              <SectionTitle className="mb-2">{m.keyIdeas}</SectionTitle>
              <ul className="list-disc space-y-1.5 pl-5 text-reading text-fg">
                {opening.ideas.map((idea) => (
                  <li key={idea['pt-BR']}>{dText(idea, locale)}</li>
                ))}
              </ul>
            </section>
            <section className={PART}>
              <SectionTitle className="mb-2">{m.traps}</SectionTitle>
              {/* Each trap's own 8px top padding would double the gap under the heading. */}
              <ul className="-mt-2 divide-y divide-line">
                {opening.traps.map((trap) => (
                  <li key={trap.name['pt-BR']}>
                    <TrapItem trap={trap} opening={opening} />
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </Card>

        <Card
          title={m.variationsTitle(opening.side)}
          actions={
            <Button size="sm" variant="ghost" onClick={reset}>
              {m.resetProgress}
            </Button>
          }
        >
          <p className="mb-3 text-sm text-fg-muted">{m.variationsHint}</p>
          <VariationList nodes={variations} opening={opening} linesById={linesById} progress={progress} today={today} />
        </Card>
      </div>
    </div>
  );
}

function VariationList({
  nodes,
  opening,
  linesById,
  progress,
  today,
}: {
  nodes: VariationNode[];
  opening: Opening;
  linesById: Map<string, OpeningLine>;
  progress: ProgressMap;
  today: string;
}) {
  const locale = useLocale();
  const { common, detail: m } = useMessages(openingsMessages);
  return (
    <ul className="divide-y divide-line">
      {nodes.map((node) => {
        const lines = node.lineIds.map((id) => linesById.get(id)).filter((l): l is OpeningLine => Boolean(l));
        const isLeaf = node.children.length === 0 && lines.length === 1;
        const s = statsForLines(lines, progress, today);
        const p = isLeaf ? progress[lines[0].id] : undefined;
        return (
          <li key={node.key} className="py-3 first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="text-sm text-fg-muted tabular-nums">{dVariationLabel(opening, node)}</span>
              <span className="font-medium text-fg">{dText(node.name, locale)}</span>
              <span className="ml-auto flex items-center gap-2">
                {isLeaf ? (
                  <>
                    <StatusBadge status={lineStatus(p, today)} />
                    {p && (
                      <span className="text-xs text-fg-muted">
                        {m.nextReview(boxLabel(p.box, locale), formatDue(p.due, today, locale))}
                      </span>
                    )}
                  </>
                ) : (
                  <span className="text-sm text-fg-muted tabular-nums">{m.learned(s.learned, s.total)}</span>
                )}
              </span>
            </div>
            {isLeaf && <p className="mt-1 text-sm text-fg-muted tabular-nums">{dMoves(opening, lines[0].sans)}</p>}
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
              <LinkButton to={paths.openingStudy(opening.id, lines[0]?.id)} variant="link" size="sm" icon={BookIcon}>
                {common.study}
              </LinkButton>
              <LinkButton
                to={paths.openingTrain(opening.id, { variation: node.key })}
                variant="link"
                size="sm"
                icon={TacticsIcon}
              >
                {isLeaf ? common.trainThisLine : m.trainVariation}
              </LinkButton>
            </div>
            {node.children.length > 0 && (
              <div className="mt-3 border-l border-line pl-4">
                <VariationList nodes={node.children} opening={opening} linesById={linesById} progress={progress} today={today} />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function TrapItem({ trap, opening }: { trap: Trap; opening: Opening }) {
  const locale = useLocale();
  const m = useMessages(openingsMessages).detail;
  const [boardOpen, setBoardOpen] = useState(false);
  return (
    <details className="group py-2">
      <summary className="-mx-2 flex cursor-pointer list-none items-center justify-between gap-2 rounded-control px-2 py-1 font-medium text-fg transition-colors duration-150 hover:bg-surface-2 [&::-webkit-details-marker]:hidden">
        {dText(trap.name, locale)}
        <ChevronDownIcon
          size={16}
          aria-hidden="true"
          className="shrink-0 text-fg-muted transition-transform duration-150 group-open:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      <div className="pt-1 pb-2">
        <p className="text-sm text-fg-muted">{dText(trap.description, locale)}</p>
        {trap.moves && (
          <>
            <p className="mt-2 text-sm text-fg-muted tabular-nums">{dMoves(opening, trap.moves)}</p>
            <Button size="sm" className="mt-3" aria-expanded={boardOpen} onClick={() => setBoardOpen((o) => !o)}>
              {boardOpen ? m.hideBoard : m.showBoard}
            </Button>
            {boardOpen && <TrapViewer moves={trap.moves} opening={opening} />}
          </>
        )}
      </div>
    </details>
  );
}

function TrapViewer({ moves, opening }: { moves: string[]; opening: Opening }) {
  const positions = useMemo(() => computePositions(startFenOf(opening), moves), [moves, opening]);
  const [ply, setPly] = useState(positions.length - 1);
  const pos = positions[ply];
  const last = positions.length - 1;
  const m = useMessages(openingsMessages).common;
  return (
    <div className="mt-3 max-w-80">
      <Board fen={pos.fen} orientation={opening.side} lastMove={pos.lastMove} />
      <div className="mt-2 flex items-center gap-1">
        <IconButton size="sm" icon={FirstIcon} aria-label={m.start} onClick={() => setPly(0)} disabled={ply === 0} />
        <IconButton size="sm" icon={PrevIcon} aria-label={m.back} onClick={() => setPly((p) => Math.max(0, p - 1))} disabled={ply === 0} />
        <IconButton
          size="sm"
          icon={NextIcon}
          aria-label={m.forward}
          onClick={() => setPly((p) => Math.min(last, p + 1))}
          disabled={ply === last}
        />
        <IconButton size="sm" icon={LastIcon} aria-label={m.end} onClick={() => setPly(last)} disabled={ply === last} />
        <span className="ml-2 text-sm text-fg-muted tabular-nums">
          {ply}/{last}
        </span>
      </div>
      <AnalyzeLink fen={pos.fen} className="mt-2" />
    </div>
  );
}
