import { Link } from 'react-router-dom';
import { PageHeader } from '../../components/ui.tsx';

export default function HomePage() {
  return (
    <div>
      <PageHeader title="Início" subtitle="Aprenda aberturas, jogue contra o Stockfish e revise suas partidas." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { to: '/aberturas', label: 'Aberturas' },
          { to: '/jogar', label: 'Jogar' },
          { to: '/analise', label: 'Análise' },
          { to: '/revisao', label: 'Revisão' },
        ].map((l) => (
          <Link key={l.to} to={l.to} className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 hover:border-zinc-700">
            {l.label}
          </Link>
        ))}
      </div>
    </div>
  );
}
