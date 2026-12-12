import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, PageHeader } from '../../../components/ui.tsx';
import { cn } from '../../../lib/cn.ts';
import { OPENINGS } from '../data/index.ts';
import { ecoMatches, normalizeSearch } from '../model/format.ts';
import { flattenVariations, getLines, getVariationTree } from '../model/lines.ts';
import { allLines, statsForLines, statsForOpening } from '../model/stats.ts';
import type { ProgressMap } from '../model/srs.ts';
import type { Opening } from '../model/types.ts';
import { todayISO, useProgress } from '../progressStore.ts';
import { ProgressBar, SideBadge } from './common.tsx';
import { dText } from './notation.ts';

type Filter = 'todas' | 'white' | 'black';

function searchText(o: Opening): string {
  const variations = flattenVariations(getVariationTree(o)).map(({ node }) => node.name);
  return normalizeSearch([o.name, o.englishName, o.eco, o.description, ...variations].join(' '));
}

export default function CatalogPage() {
  const progress = useProgress();
  const today = todayISO();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('todas');
  const index = useMemo(() => OPENINGS.map((o) => ({ opening: o, text: searchText(o) })), []);
  const overall = statsForLines(allLines(OPENINGS), progress, today);

  const q = normalizeSearch(query.trim());
  const visible = index.filter(
    ({ opening, text }) =>
      (filter === 'todas' || opening.side === filter) && (!q || text.includes(q) || ecoMatches(opening.eco, q)),
  );
  const whites = visible.filter((x) => x.opening.side === 'white').map((x) => x.opening);
  const blacks = visible.filter((x) => x.opening.side === 'black').map((x) => x.opening);

  return (
    <div>
      <PageHeader
        title="Aberturas e Defesas"
        subtitle="Estude as linhas, escolha como o oponente vai jogar e treine com repetição espaçada."
      />

      <div className="mb-6 grid gap-4 md:grid-cols-[2fr_1fr]">
        <Card title="Seu progresso">
          <p className="mb-2 text-sm text-zinc-300">
            <span className="text-2xl font-semibold text-zinc-100">{overall.learned}</span> de {overall.total} linhas aprendidas
          </p>
          <ProgressBar value={overall.learned} total={overall.total} label="Linhas aprendidas" />
        </Card>
        <Card title="Para revisar hoje">
          <p className="mb-3 text-sm text-zinc-300">
            <span className="text-2xl font-semibold text-zinc-100">{overall.due}</span>{' '}
            {overall.due === 1 ? 'linha pendente' : 'linhas pendentes'}
          </p>
          {overall.due > 0 ? (
            <Link to="revisar">
              <Button variant="primary" size="sm">Revisar agora</Button>
            </Link>
          ) : (
            <p className="text-xs text-zinc-500">Nada pendente. Treine uma linha nova!</p>
          )}
        </Card>
      </div>

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar abertura, variação ou ECO (ex.: Najdorf, B12)…"
          aria-label="Buscar aberturas"
          className="h-10 min-w-0 flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-accent-500 focus:outline-none"
        />
        <div className="flex gap-1 rounded-lg border border-zinc-800 bg-zinc-900 p-1" role="group" aria-label="Filtrar por cor">
          {(
            [
              ['todas', 'Todas'],
              ['white', 'Brancas'],
              ['black', 'Pretas'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setFilter(value)}
              aria-pressed={filter === value}
              className={cn(
                'rounded-md px-3 py-1 text-sm',
                filter === value ? 'bg-zinc-700 text-white' : 'text-zinc-400 hover:text-zinc-200',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {visible.length === 0 && <p className="text-sm text-zinc-400">Nenhuma abertura encontrada para “{query}”.</p>}

      {whites.length > 0 && (
        <Section title="Aberturas com Brancas" subtitle="Você joga de brancas e escolhe como as pretas vão se defender.">
          {whites.map((o) => (
            <OpeningCard key={o.id} opening={o} progress={progress} today={today} />
          ))}
        </Section>
      )}
      {blacks.length > 0 && (
        <Section title="Defesas com Pretas" subtitle="Você joga de pretas e escolhe como as brancas vão atacar.">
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
    <section className="mb-8">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mb-3 text-sm text-zinc-400">{subtitle}</p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
    </section>
  );
}

function OpeningCard({ opening, progress, today }: { opening: Opening; progress: ProgressMap; today: string }) {
  const stats = statsForOpening(opening, progress, today);
  const variations = flattenVariations(getVariationTree(opening)).length;
  return (
    <Link
      to={opening.id}
      className="group flex flex-col rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 transition-colors hover:border-accent-500/60 hover:bg-zinc-900"
    >
      <div className="mb-2 flex items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold text-zinc-100 group-hover:text-white">{opening.name}</h3>
          <p className="text-xs text-zinc-500">
            {opening.englishName} · {opening.eco}
          </p>
        </div>
        <SideBadge side={opening.side} />
      </div>
      <p className="mb-3 line-clamp-2 text-sm text-zinc-400">{dText(opening.description)}</p>
      <div className="mt-auto">
        <div className="mb-1 flex justify-between text-xs text-zinc-400">
          <span>
            {variations} variações · {getLines(opening).length} linhas
          </span>
          <span>
            {stats.learned}/{stats.total}
            {stats.due > 0 && <span className="ml-2 rounded bg-sky-500/15 px-1.5 text-sky-300">{stats.due} p/ revisar</span>}
          </span>
        </div>
        <ProgressBar value={stats.learned} total={stats.total} label={`Progresso em ${opening.name}`} />
      </div>
    </Link>
  );
}
