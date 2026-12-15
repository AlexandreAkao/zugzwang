import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { paths } from '../../../lib/paths.ts';
import { Badge, LinkButton, PageHeader, ProgressBar, SegmentedControl, Stat } from '../../../components/ui.tsx';
import { tx, useLocale, useMessages } from '../../../i18n/index.ts';
import { cn } from '../../../lib/cn.ts';
import { OPENINGS } from '../data/index.ts';
import { openingsMessages } from '../messages.ts';
import { flattenVariations, getLines, getVariationTree } from '../model/lines.ts';
import { matchesQuery, searchIndex } from '../model/search.ts';
import { allLines, statsForLines, statsForOpening } from '../model/stats.ts';
import type { ProgressMap } from '../model/srs.ts';
import type { Opening } from '../model/types.ts';
import { todayISO, useProgress } from '../progressStore.ts';
import { SEARCH_CLASS, SideBadge } from './common.tsx';
import { dText } from './notation.ts';

type Filter = 'todas' | 'white' | 'black';

export default function CatalogPage() {
  const progress = useProgress();
  const today = todayISO();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('todas');
  const m = useMessages(openingsMessages).catalog;
  const index = useMemo(() => OPENINGS.map((o) => ({ opening: o, text: searchIndex(o) })), []);
  const overall = statsForLines(allLines(OPENINGS), progress, today);

  const visible = index.filter(
    ({ opening, text }) => (filter === 'todas' || opening.side === filter) && matchesQuery(opening, text, query),
  );
  const whites = visible.filter((x) => x.opening.side === 'white').map((x) => x.opening);
  const blacks = visible.filter((x) => x.opening.side === 'black').map((x) => x.opening);

  return (
    <div>
      <PageHeader title={m.title} subtitle={m.subtitle} />

      <div className="mb-6 grid grid-cols-2 gap-4">
        <Stat
          label={m.linesLearned}
          value={overall.learned}
          hint={
            <>
              {m.ofTotal(overall.total)}
              <ProgressBar value={overall.learned} max={overall.total} aria-label={m.linesLearned} size="sm" className="mt-2" />
            </>
          }
        />
        <Stat
          label={m.dueToday}
          value={overall.due}
          tone={overall.due > 0 ? 'accent' : 'neutral'}
          hint={
            overall.due > 0 ? (
              <LinkButton to={paths.openingsReview()} variant="primary" size="sm" className="mt-1">
                {m.reviewNow}
              </LinkButton>
            ) : (
              m.nothingDue
            )
          }
        />
      </div>

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={m.searchPlaceholder}
          aria-label={m.searchLabel}
          className={cn(SEARCH_CLASS, 'sm:flex-1')}
        />
        <SegmentedControl
          aria-label={m.filterLabel}
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'todas', label: m.all },
            { value: 'white', label: m.white },
            { value: 'black', label: m.black },
          ]}
          className="self-start sm:self-auto"
        />
      </div>

      {visible.length === 0 && <p className="text-sm text-fg-muted">{m.noResults(query)}</p>}

      {whites.length > 0 && (
        <Section title={m.whiteTitle} subtitle={m.whiteSubtitle}>
          {whites.map((o) => (
            <OpeningCard key={o.id} opening={o} progress={progress} today={today} />
          ))}
        </Section>
      )}
      {blacks.length > 0 && (
        <Section title={m.blackTitle} subtitle={m.blackSubtitle}>
          {blacks.map((o) => (
            <OpeningCard key={o.id} opening={o} progress={progress} today={today} />
          ))}
        </Section>
      )}
    </div>
  );
}

function Section({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <section className="mb-6">
      <h2 className="text-[15px] font-semibold text-fg">{title}</h2>
      <p className="mb-4 text-sm text-fg-muted">{subtitle}</p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
    </section>
  );
}

function OpeningCard({ opening, progress, today }: { opening: Opening; progress: ProgressMap; today: string }) {
  const locale = useLocale();
  const m = useMessages(openingsMessages).catalog;
  const name = tx(opening.name, locale);
  const stats = statsForOpening(opening, progress, today);
  const variations = flattenVariations(getVariationTree(opening)).length;
  return (
    <Link
      to={paths.opening(opening.id)}
      className="flex flex-col rounded-card border border-line bg-surface p-4 transition-colors duration-150 hover:border-line-strong"
    >
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold text-fg">{name}</h3>
          <p className="text-xs text-fg-muted">{locale === 'pt-BR' ? `${opening.name.en} · ${opening.eco}` : opening.eco}</p>
        </div>
        <SideBadge side={opening.side} />
      </div>
      <p className="mb-3 line-clamp-2 text-sm text-fg-muted">{dText(opening.description, locale)}</p>
      <div className="mt-auto">
        <div className="mb-1.5 flex items-center justify-between gap-2 text-xs text-fg-muted">
          <span>{m.counts(variations, getLines(opening).length)}</span>
          <span className="flex items-center gap-2 tabular-nums">
            {stats.due > 0 && <Badge size="sm" tone="info">{m.due(stats.due)}</Badge>}
            {stats.learned}/{stats.total}
          </span>
        </div>
        <ProgressBar value={stats.learned} max={stats.total} aria-label={m.progressIn(name)} size="sm" />
      </div>
    </Link>
  );
}
