import { useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Button, Card } from '../../../components/ui.tsx';
import { tx, useLocale, useMessages } from '../../../i18n/index.ts';
import { cn } from '../../../lib/cn.ts';
import { QUERY, paths } from '../../../lib/paths.ts';
import { getOpening } from '../data/index.ts';
import { openingsMessages } from '../messages.ts';
import { flattenVariations, getLines, getVariationTree, type VariationNode } from '../model/lines.ts';
import { pickNextLine, resolveSelection, type TrainingSelection } from '../model/training.ts';
import type { Opening, OpeningLine } from '../model/types.ts';
import { loadProgress, loadSelection, saveSelection, todayISO } from '../progressStore.ts';
import { BackLink, SideBadge } from './common.tsx';
import NotFound from './NotFound.tsx';
import TrainerSession from './TrainerSession.tsx';
import { useDocumentTitle } from '../../../components/useDocumentTitle.ts';
import { dMoves, dText, dVariationLabel } from './notation.ts';

type Mode = TrainingSelection['mode'];

export default function TrainPage() {
  const { openingId = '' } = useParams();
  const [params] = useSearchParams();
  const opening = getOpening(openingId);
  if (!opening) return <NotFound />;
  const variation = params.get(QUERY.variation);
  const line = params.get(QUERY.line);
  return <Train key={`${opening.id}|${variation ?? ''}|${line ?? ''}`} opening={opening} variation={variation} line={line} />;
}

function initialSelection(opening: Opening, variation: string | null, line: string | null): TrainingSelection {
  const variations = flattenVariations(getVariationTree(opening));
  if (variation && variations.some(({ node }) => node.key === variation)) return { mode: 'variation', key: variation };
  if (line && getLines(opening).some((l) => l.id === line)) return { mode: 'custom', lineIds: [line] };
  const saved = loadSelection(opening.id);
  if (saved && resolveSelection(opening, saved).length > 0) return saved;
  return { mode: 'random' };
}

function Train({ opening, variation, line }: { opening: Opening; variation: string | null; line: string | null }) {
  const variations = useMemo(() => getVariationTree(opening), [opening]);
  const flat = useMemo(() => flattenVariations(variations), [variations]);
  const allLines = getLines(opening);
  const initial = useMemo(() => initialSelection(opening, variation, line), [opening, variation, line]);

  const [mode, setMode] = useState<Mode>(initial.mode);
  const [variationKey, setVariationKey] = useState(initial.mode === 'variation' ? initial.key : flat[0]?.node.key ?? '');
  const [checked, setChecked] = useState<Set<string>>(
    () => new Set(initial.mode === 'custom' ? initial.lineIds : allLines.map((l) => l.id)),
  );
  const [session, setSession] = useState<{ first: OpeningLine; pool: OpeningLine[] } | null>(null);
  const locale = useLocale();
  const { common, train: m } = useMessages(openingsMessages);
  const name = tx(opening.name, locale);
  useDocumentTitle(m.title(name));

  const selection: TrainingSelection =
    mode === 'random' ? { mode } : mode === 'variation' ? { mode, key: variationKey } : { mode, lineIds: [...checked] };
  const pool = resolveSelection(opening, selection);

  function start() {
    if (pool.length === 0) return;
    saveSelection(opening.id, selection);
    const first = pickNextLine(pool, { progress: loadProgress(), today: todayISO() });
    if (first) setSession({ first, pool });
  }

  return (
    <div>
      <BackLink to={paths.opening(opening.id)}>{name}</BackLink>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{m.title(name)}</h1>
        <SideBadge side={opening.side} />
      </div>

      {session ? (
        <TrainerSession
          initialLine={session.first}
          pickNext={(previous) =>
            pickNextLine(session.pool, { progress: loadProgress(), today: todayISO(), previousId: previous.id }) ?? null
          }
          exitLabel={m.changeSelection}
          onExit={() => setSession(null)}
        />
      ) : (
        <Card title={m.howWillPlay(opening.side)}>
          <p className="mb-4 text-sm text-zinc-400">{m.intro(opening.side)}</p>

          <div className="space-y-3" role="radiogroup" aria-label={m.modeLabel}>
            <ModeOption
              value="variation"
              current={mode}
              onSelect={setMode}
              title={m.specificTitle}
              description={m.specificDescription(opening.side)}
            >
              <select
                value={variationKey}
                onChange={(e) => {
                  setVariationKey(e.target.value);
                  setMode('variation');
                }}
                aria-label={m.variationLabel}
                className="mt-2 h-10 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2 text-sm text-zinc-100"
              >
                {flat.map(({ node, depth }) => (
                  <option key={node.key} value={node.key}>
                    {'   '.repeat(depth)}
                    {dVariationLabel(opening, node)} — {dText(node.name, locale)} ({common.lines(node.lineIds.length)})
                  </option>
                ))}
              </select>
            </ModeOption>

            <ModeOption
              value="custom"
              current={mode}
              onSelect={setMode}
              title={m.customTitle}
              description={m.customDescription}
            >
              <div className="mt-2 flex gap-3 text-xs">
                <button type="button" className="text-accent-400 hover:underline" onClick={() => { setChecked(new Set(allLines.map((l) => l.id))); setMode('custom'); }}>
                  {m.selectAll}
                </button>
                <button type="button" className="text-zinc-400 hover:underline" onClick={() => { setChecked(new Set()); setMode('custom'); }}>
                  {m.clear}
                </button>
              </div>
              <CheckTree
                opening={opening}
                nodes={variations}
                checked={checked}
                onToggle={(ids, on) => {
                  setMode('custom');
                  setChecked((prev) => {
                    const next = new Set(prev);
                    for (const id of ids) {
                      if (on) next.add(id);
                      else next.delete(id);
                    }
                    return next;
                  });
                }}
              />
            </ModeOption>

            <ModeOption
              value="random"
              current={mode}
              onSelect={setMode}
              title={m.randomTitle}
              description={m.randomDescription(opening.side)}
            />
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-zinc-800 pt-4">
            <Button variant="primary" onClick={start} disabled={pool.length === 0}>
              {m.start}
            </Button>
            <span className="text-sm text-zinc-400">
              {pool.length === 0 ? m.selectOne : m.selected(pool.length)}
            </span>
          </div>
          {pool.length > 0 && pool.length <= 4 && (
            <ul className="mt-3 space-y-1 text-xs text-zinc-500">
              {pool.map((l) => (
                <li key={l.id}>
                  <span className="text-zinc-300">{dText(l.name, locale)}</span> — <span className="font-mono">{dMoves(opening, l.sans)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}

function ModeOption({
  value,
  current,
  onSelect,
  title,
  description,
  children,
}: {
  value: Mode;
  current: Mode;
  onSelect: (m: Mode) => void;
  title: string;
  description: string;
  children?: React.ReactNode;
}) {
  const active = value === current;
  return (
    <div className={cn('rounded-lg border p-3', active ? 'border-accent-500/60 bg-accent-500/5' : 'border-zinc-800 bg-zinc-950/40')}>
      <label className="flex cursor-pointer items-start gap-3">
        <input type="radio" name="opponent-mode" className="mt-1" checked={active} onChange={() => onSelect(value)} />
        <span>
          <span className="block font-medium text-zinc-100">{title}</span>
          <span className="block text-sm text-zinc-400">{description}</span>
        </span>
      </label>
      {children && <div className="pl-7">{children}</div>}
    </div>
  );
}

function CheckTree({
  opening,
  nodes,
  checked,
  onToggle,
}: {
  opening: Opening;
  nodes: VariationNode[];
  checked: Set<string>;
  onToggle: (lineIds: string[], on: boolean) => void;
}) {
  const locale = useLocale();
  return (
    <ul className="mt-1 space-y-1">
      {nodes.map((node) => {
        const count = node.lineIds.filter((id) => checked.has(id)).length;
        const all = count === node.lineIds.length && count > 0;
        const some = count > 0 && !all;
        return (
          <li key={node.key}>
            <label className="flex cursor-pointer items-center gap-2 py-0.5 text-sm">
              <input
                type="checkbox"
                checked={all}
                ref={(el) => {
                  if (el) el.indeterminate = some;
                }}
                onChange={() => onToggle(node.lineIds, !all)}
                aria-label={`${dVariationLabel(opening, node)} ${dText(node.name, locale)}`}
              />
              <span className="font-mono text-xs text-zinc-500">{dVariationLabel(opening, node)}</span>
              <span className="text-zinc-200">{dText(node.name, locale)}</span>
            </label>
            {node.children.length > 0 && (
              <div className="ml-5 border-l border-zinc-800 pl-2">
                <CheckTree opening={opening} nodes={node.children} checked={checked} onToggle={onToggle} />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
