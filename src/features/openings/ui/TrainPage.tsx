import { useMemo, useState, type ReactNode } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Button, Card, Checkbox, PageHeader, Radio, Select, TacticsIcon } from '../../../components/ui.tsx';
import { tx, useLocale, useMessages } from '../../../i18n/index.ts';
import { cn } from '../../../lib/cn.ts';
import { QUERY, paths } from '../../../lib/paths.ts';
import { getOpening } from '../data/index.ts';
import { openingsMessages } from '../messages.ts';
import { flattenVariations, getLines, getVariationTree, type VariationNode } from '../model/lines.ts';
import { pickNextLine, resolveSelection, type TrainingSelection } from '../model/training.ts';
import type { Opening, OpeningLine } from '../model/types.ts';
import { loadProgress, loadSelection, saveSelection, todayISO } from '../progressStore.ts';
import { SideBadge } from './common.tsx';
import NotFound from './NotFound.tsx';
import TrainerSession from './TrainerSession.tsx';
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

  const selection: TrainingSelection =
    mode === 'random' ? { mode } : mode === 'variation' ? { mode, key: variationKey } : { mode, lineIds: [...checked] };
  const pool = resolveSelection(opening, selection);

  function start() {
    if (pool.length === 0) return;
    saveSelection(opening.id, selection);
    const first = pickNextLine(pool, { progress: loadProgress(), today: todayISO() });
    if (!first) return;
    setSession({ first, pool });
    // On a phone Start sits under the long setup card: open the session at the top, with the board in view.
    window.scrollTo(0, 0);
  }

  const header = (
    <PageHeader
      title={m.title(name)}
      backTo={paths.opening(opening.id)}
      backLabel={name}
      subtitle={<SideBadge side={opening.side} />}
    />
  );

  if (session) {
    return (
      <div>
        {header}
        <TrainerSession
          initialLine={session.first}
          pickNext={(previous) =>
            pickNextLine(session.pool, { progress: loadProgress(), today: todayISO(), previousId: previous.id }) ?? null
          }
          exitLabel={m.changeSelection}
          onExit={() => setSession(null)}
        />
      </div>
    );
  }

  return (
    <div>
      {header}
      <Card title={m.howWillPlay(opening.side)}>
        <p className="mb-4 text-fg-muted">{m.intro(opening.side)}</p>

        <div className="flex flex-col gap-2" role="radiogroup" aria-label={m.modeLabel}>
          <ModeTile
            value="variation"
            current={mode}
            onSelect={setMode}
            title={m.specificTitle}
            description={m.specificDescription(opening.side)}
          >
            <Select
              label={m.variationLabel}
              value={variationKey}
              onChange={(e) => {
                setVariationKey(e.target.value);
                setMode('variation');
              }}
            >
              {flat.map(({ node, depth }) => (
                <option key={node.key} value={node.key}>
                  {'\u00a0\u00a0\u00a0'.repeat(depth)}
                  {dVariationLabel(opening, node)} — {dText(node.name, locale)} ({common.lines(node.lineIds.length)})
                </option>
              ))}
            </Select>
          </ModeTile>

          <ModeTile
            value="custom"
            current={mode}
            onSelect={setMode}
            title={m.customTitle}
            description={m.customDescription}
          >
            <div className="mb-2 flex gap-1">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setChecked(new Set(allLines.map((l) => l.id)));
                  setMode('custom');
                }}
              >
                {m.selectAll}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setChecked(new Set());
                  setMode('custom');
                }}
              >
                {m.clear}
              </Button>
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
          </ModeTile>

          <ModeTile
            value="random"
            current={mode}
            onSelect={setMode}
            title={m.randomTitle}
            description={m.randomDescription(opening.side)}
          />
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4">
          <Button variant="primary" icon={TacticsIcon} onClick={start} disabled={pool.length === 0}>
            {m.start}
          </Button>
          <span className="text-fg-muted tabular-nums">{pool.length === 0 ? m.selectOne : m.selected(pool.length)}</span>
        </div>
        {pool.length > 0 && pool.length <= 4 && (
          <ul className="mt-3 flex flex-col gap-1 text-sm">
            {pool.map((l) => (
              <li key={l.id}>
                <span className="text-fg">{dText(l.name, locale)}</span>
                <span className="block text-fg-muted tabular-nums">{dMoves(opening, l.sans)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

/** A mode as a tile, like Play's levels: the whole tile takes a pointer click, the radio is the only keyboard stop. */
function ModeTile({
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
  children?: ReactNode;
}) {
  const active = value === current;
  const select = () => onSelect(value);
  return (
    <div
      onClick={select}
      className={cn(
        'cursor-pointer rounded-control border px-3 py-2 transition-colors duration-150 motion-reduce:transition-none',
        active ? 'border-accent bg-accent-soft' : 'border-line hover:border-line-strong',
      )}
    >
      <Radio
        name="opponent-mode"
        value={value}
        checked={active}
        onChange={select}
        label={<span className="font-medium">{title}</span>}
        description={description}
      />
      {children && <div className="mt-2 pl-6">{children}</div>}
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
    <ul className="flex flex-col gap-1">
      {nodes.map((node) => {
        const count = node.lineIds.filter((id) => checked.has(id)).length;
        const all = count === node.lineIds.length && count > 0;
        const some = count > 0 && !all;
        return (
          <li key={node.key}>
            <Checkbox
              checked={all}
              indeterminate={some}
              onChange={() => onToggle(node.lineIds, !all)}
              label={
                <>
                  <span className="text-fg-muted tabular-nums">{dVariationLabel(opening, node)}</span>{' '}
                  <span className="text-fg">{dText(node.name, locale)}</span>
                </>
              }
            />
            {node.children.length > 0 && (
              <div className="mt-1 ml-2 border-l border-line pl-4">
                <CheckTree opening={opening} nodes={node.children} checked={checked} onToggle={onToggle} />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
