import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Board } from '../../../components/Board.tsx';
import { Button, Card, PageHeader } from '../../../components/ui.tsx';
import { getOpening } from '../data/index.ts';
import { boxLabel, formatDue, lineStatus } from '../model/format.ts';
import { getLines, getVariationTree, startFenOf, type VariationNode } from '../model/lines.ts';
import { computePositions } from '../model/position.ts';
import type { ProgressMap } from '../model/srs.ts';
import { statsForLines, statsForOpening } from '../model/stats.ts';
import type { Opening, OpeningLine, Trap } from '../model/types.ts';
import { resetLines, todayISO, useProgress } from '../progressStore.ts';
import { AnalyzeLink, BackLink, ProgressBar, SideBadge, StatusBadge } from './common.tsx';
import NotFound from './NotFound.tsx';
import { dMoves, dText, dVariationLabel } from './notation.ts';

export default function OpeningDetailPage() {
  const { openingId = '' } = useParams();
  const opening = getOpening(openingId);
  const progress = useProgress();
  if (!opening) return <NotFound />;
  return <Detail opening={opening} progress={progress} />;
}

function Detail({ opening, progress }: { opening: Opening; progress: ProgressMap }) {
  const today = todayISO();
  const stats = statsForOpening(opening, progress, today);
  const variations = getVariationTree(opening);
  const linesById = new Map(getLines(opening).map((l) => [l.id, l]));

  function reset() {
    if (window.confirm(`Apagar o progresso de todas as linhas de ${opening.name}?`)) resetLines([...linesById.keys()]);
  }

  return (
    <div>
      <BackLink to="/aberturas">Todas as aberturas</BackLink>
      <PageHeader
        title={opening.name}
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-2">
            <SideBadge side={opening.side} /> {opening.englishName} · ECO {opening.eco}
          </span>
        }
        actions={
          <>
            <Link to="estudar">
              <Button>📖 Estudar</Button>
            </Link>
            <Link to="treinar">
              <Button variant="primary">🎯 Treinar</Button>
            </Link>
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <div className="space-y-4">
          <Card title="Sobre">
            <p className="text-sm leading-relaxed text-zinc-300">{dText(opening.description)}</p>
            <div className="mt-4">
              <div className="mb-1 flex justify-between text-xs text-zinc-400">
                <span>Linhas aprendidas</span>
                <span>
                  {stats.learned}/{stats.total}
                  {stats.due > 0 && ` · ${stats.due} para revisar`}
                </span>
              </div>
              <ProgressBar value={stats.learned} total={stats.total} />
            </div>
          </Card>
          <Card title="Ideias-chave">
            <ul className="list-disc space-y-1.5 pl-5 text-sm text-zinc-300">
              {opening.ideas.map((idea) => (
                <li key={idea}>{dText(idea)}</li>
              ))}
            </ul>
          </Card>
          <Card title="Armadilhas e cuidados">
            <div className="space-y-3">
              {opening.traps.map((trap) => (
                <TrapItem key={trap.name} trap={trap} opening={opening} />
              ))}
            </div>
          </Card>
        </div>

        <Card
          title={opening.side === 'white' ? 'Como as pretas podem se defender' : 'Como as brancas podem atacar'}
          actions={
            <button type="button" onClick={reset} className="text-xs text-zinc-500 hover:text-red-400">
              Zerar progresso
            </button>
          }
        >
          <p className="mb-3 text-sm text-zinc-400">
            Escolha uma variação para estudar ou treinar só contra ela — ou treine todas no modo aleatório.
          </p>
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
  return (
    <ul className="space-y-2">
      {nodes.map((node) => {
        const lines = node.lineIds.map((id) => linesById.get(id)).filter((l): l is OpeningLine => Boolean(l));
        const isLeaf = node.children.length === 0 && lines.length === 1;
        const s = statsForLines(lines, progress, today);
        const p = isLeaf ? progress[lines[0].id] : undefined;
        return (
          <li key={node.key} className="rounded-lg border border-zinc-800 bg-zinc-950/40 p-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs text-zinc-500">{dVariationLabel(opening, node)}</span>
              <span className="font-medium text-zinc-100">{dText(node.name)}</span>
              <span className="ml-auto flex items-center gap-2">
                {isLeaf ? (
                  <>
                    <StatusBadge status={lineStatus(p, today)} />
                    {p && <span className="text-xs text-zinc-500">{boxLabel(p.box)} · revisão {formatDue(p.due, today)}</span>}
                  </>
                ) : (
                  <span className="text-xs text-zinc-400">
                    {s.learned}/{s.total} aprendidas
                  </span>
                )}
              </span>
            </div>
            {isLeaf && <p className="mt-1 font-mono text-xs text-zinc-500">{dMoves(opening, lines[0].sans)}</p>}
            <div className="mt-2 flex flex-wrap gap-2">
              <Link to={`estudar?linha=${encodeURIComponent(lines[0]?.id ?? '')}`} className="text-xs text-zinc-300 hover:text-white">
                📖 Estudar
              </Link>
              <Link to={`treinar?variacao=${encodeURIComponent(node.key)}`} className="text-xs text-accent-400 hover:underline">
                🎯 Treinar {isLeaf ? 'esta linha' : 'esta variação'}
              </Link>
            </div>
            {node.children.length > 0 && (
              <div className="mt-2 border-l border-zinc-800 pl-3">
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
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-950/40 p-3">
      <p className="font-medium text-zinc-100">{dText(trap.name)}</p>
      <p className="mt-1 text-sm text-zinc-400">{dText(trap.description)}</p>
      {trap.moves && (
        <>
          <p className="mt-2 font-mono text-xs text-zinc-500">{dMoves(opening, trap.moves)}</p>
          <button type="button" className="mt-2 text-xs text-accent-400 hover:underline" onClick={() => setOpen((o) => !o)}>
            {open ? 'Fechar tabuleiro' : 'Ver no tabuleiro'}
          </button>
          {open && <TrapViewer moves={trap.moves} opening={opening} />}
        </>
      )}
    </div>
  );
}

function TrapViewer({ moves, opening }: { moves: string[]; opening: Opening }) {
  const positions = useMemo(() => computePositions(startFenOf(opening), moves), [moves, opening]);
  const [ply, setPly] = useState(positions.length - 1);
  const pos = positions[ply];
  return (
    <div className="mt-3 max-w-sm">
      <Board fen={pos.fen} orientation={opening.side} lastMove={pos.lastMove} />
      <div className="mt-2 flex items-center gap-2">
        <Button size="sm" onClick={() => setPly(0)} disabled={ply === 0} aria-label="Início">⏮</Button>
        <Button size="sm" onClick={() => setPly((p) => Math.max(0, p - 1))} disabled={ply === 0} aria-label="Voltar">◀</Button>
        <Button size="sm" onClick={() => setPly((p) => Math.min(positions.length - 1, p + 1))} disabled={ply === positions.length - 1} aria-label="Avançar">▶</Button>
        <Button size="sm" onClick={() => setPly(positions.length - 1)} disabled={ply === positions.length - 1} aria-label="Fim">⏭</Button>
        <span className="text-xs text-zinc-500">
          {ply}/{positions.length - 1}
        </span>
      </div>
      <AnalyzeLink fen={pos.fen} className="mt-2 inline-block" />
    </div>
  );
}
