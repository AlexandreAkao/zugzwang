import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Card } from '../../components/ui.tsx';
import { cn } from '../../lib/cn.ts';
import { listGames, type GameSource, type StoredGame } from '../../lib/games.ts';
import { getOpeningsSummary } from '../openings/summary.ts';
import { getReviewSummary } from '../review/summary.ts';
import { getTacticsSummary } from '../tactics/summary.ts';

const SOURCE_LABELS: Record<GameSource, string> = {
  bot: 'Stockfish',
  lichess: 'Lichess',
  chesscom: 'Chess.com',
  pgn: 'PGN',
};

const QUICK_LINKS = [
  { to: '/aberturas', title: 'Treinar aberturas', text: 'Aprenda linhas e revise com repetição espaçada.', icon: '📖' },
  { to: '/taticas', title: 'Resolver táticas', text: 'Garfos, cravadas, mates e mais de 700 problemas.', icon: '⚔️' },
  { to: '/jogar', title: 'Jogar', text: 'Enfrente o Stockfish em 8 níveis.', icon: '♟' },
  { to: '/revisao', title: 'Revisar partidas', text: 'Importe do Lichess, Chess.com ou PGN.', icon: '🔍' },
  { to: '/analise', title: 'Tabuleiro de análise', text: 'Explore qualquer posição com o motor.', icon: '🧠' },
];

function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

export default function HomePage() {
  const [openings] = useState(() =>
    safe(getOpeningsSummary, { linesLearned: 0, linesTotal: 0, dueForReview: 0 }),
  );
  const [review] = useState(() =>
    safe(getReviewSummary, { gamesReviewed: 0, avgAccuracy: null, blundersPerGame: null, mistakesToDrill: 0, topWeakness: null }),
  );
  const [games] = useState(() => safe(listGames, []));
  const [tactics] = useState(() =>
    safe(getTacticsSummary, { rating: 1500, played: 0, solved: 0, streak: 0, bestStreak: 0, accuracy: null }),
  );
  const recent = games.slice(0, 6);
  const learnedPct = openings.linesTotal > 0 ? Math.round((openings.linesLearned / openings.linesTotal) * 100) : 0;

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden rounded-2xl border border-zinc-800 bg-gradient-to-br from-zinc-900 via-zinc-900 to-emerald-950/60 p-6 sm:p-8">
        <div className="pointer-events-none absolute -right-6 -top-10 select-none text-[11rem] leading-none text-white/5">♞</div>
        <h1 className="text-3xl font-semibold tracking-tight">Bem-vindo ao Zugzwang</h1>
        <p className="mt-2 max-w-xl text-zinc-400">
          Aprenda aberturas e defesas, jogue contra o Stockfish e descubra seus erros mais comuns. Tudo roda no seu navegador.
        </p>
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {QUICK_LINKS.map((l) => (
            <Link
              key={l.to}
              to={l.to}
              className="group rounded-xl border border-zinc-800 bg-zinc-950/60 p-4 transition-colors hover:border-accent-500/60"
            >
              <span className="text-2xl">{l.icon}</span>
              <span className="mt-2 block font-medium text-zinc-100 group-hover:text-accent-300">{l.title}</span>
              <span className="mt-1 block text-sm text-zinc-500">{l.text}</span>
            </Link>
          ))}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card
          title="Aberturas"
          actions={
            <Link to="/aberturas" className="text-sm text-accent-400 hover:underline">
              Treinar →
            </Link>
          }
        >
          <div className="grid grid-cols-3 gap-3">
            <Stat label="Linhas aprendidas" value={`${openings.linesLearned}/${openings.linesTotal}`} />
            <Stat label="Para revisar hoje" value={String(openings.dueForReview)} highlight={openings.dueForReview > 0} />
            <Stat label="Progresso" value={`${learnedPct}%`} />
          </div>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-zinc-800" aria-hidden>
            <div className="h-full rounded-full bg-accent-500 transition-all" style={{ width: `${learnedPct}%` }} />
          </div>
          {openings.dueForReview > 0 ? (
            <p className="mt-3 text-sm text-zinc-400">
              Você tem {openings.dueForReview} {openings.dueForReview === 1 ? 'linha' : 'linhas'} para revisar hoje.
            </p>
          ) : (
            <p className="mt-3 text-sm text-zinc-500">Nenhuma revisão pendente. Que tal aprender uma linha nova?</p>
          )}
        </Card>

        <Card
          title="Táticas"
          actions={
            <Link to="/taticas" className="text-sm text-accent-400 hover:underline">
              Resolver →
            </Link>
          }
        >
          <div className="grid grid-cols-3 gap-3">
            <Stat label="Rating" value={String(tactics.rating)} />
            <Stat label="Sequência" value={String(tactics.streak)} highlight={tactics.streak >= 3} />
            <Stat label="Acertos" value={tactics.accuracy === null ? '—' : `${tactics.accuracy}%`} />
          </div>
          <p className="mt-4 text-sm text-zinc-400">
            {tactics.played === 0
              ? 'Resolva problemas de partidas reais: garfos, cravadas, mates e mais.'
              : `${tactics.solved} de ${tactics.played} problemas resolvidos · melhor sequência: ${tactics.bestStreak}.`}
          </p>
        </Card>

        <Card
          title="Desempenho nas partidas"
          actions={
            <Link to="/revisao" className="text-sm text-accent-400 hover:underline">
              Revisar →
            </Link>
          }
        >
          <div className="grid grid-cols-2 gap-3">
            <Stat label="Partidas revisadas" value={String(review.gamesReviewed)} />
            <Stat label="Precisão média" value={review.avgAccuracy === null ? '—' : `${review.avgAccuracy.toFixed(1)}%`} />
            <Stat label="Erros graves/partida" value={review.blundersPerGame === null ? '—' : review.blundersPerGame.toFixed(1)} />
            <Stat label="Erros para treinar" value={String(review.mistakesToDrill)} highlight={review.mistakesToDrill > 0} />
          </div>
          <p className="mt-4 text-sm text-zinc-400">
            {review.topWeakness ? (
              <>
                Principal ponto fraco: <span className="font-medium text-zinc-200">{review.topWeakness}</span>
              </>
            ) : review.gamesReviewed === 0 ? (
              'Revise suas partidas para descobrir seus pontos fracos.'
            ) : (
              'Nenhum ponto fraco recorrente encontrado ainda.'
            )}
          </p>
        </Card>
      </div>

      <Card
        title="Partidas recentes"
        actions={
          games.length > recent.length ? (
            <Link to="/revisao" className="text-sm text-accent-400 hover:underline">
              Ver todas ({games.length})
            </Link>
          ) : undefined
        }
      >
        {recent.length === 0 ? (
          <EmptyGames />
        ) : (
          <ul className="divide-y divide-zinc-800">
            {recent.map((g) => (
              <GameRow key={g.id} game={g} />
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function Stat({ label, value, highlight }: { label: string; value: ReactNode; highlight?: boolean }) {
  return (
    <div className="rounded-lg bg-zinc-950/60 p-3">
      <div className={cn('text-xl font-semibold tabular-nums', highlight ? 'text-accent-400' : 'text-zinc-100')}>{value}</div>
      <div className="mt-0.5 text-xs text-zinc-500">{label}</div>
    </div>
  );
}

function resultBadge(game: StoredGame): { text: string; className: string } {
  if (game.result === '1/2-1/2') return { text: '½–½', className: 'bg-zinc-700 text-zinc-200' };
  if (game.result !== '1-0' && game.result !== '0-1') return { text: game.result || '*', className: 'bg-zinc-800 text-zinc-400' };
  if (!game.playerColor) return { text: game.result, className: 'bg-zinc-700 text-zinc-200' };
  const won = (game.result === '1-0') === (game.playerColor === 'white');
  return won
    ? { text: 'Vitória', className: 'bg-accent-500/15 text-accent-300' }
    : { text: 'Derrota', className: 'bg-red-500/15 text-red-300' };
}

function formatDate(game: StoredGame): string {
  const raw = game.playedAt ?? game.importedAt;
  const d = new Date(raw.replace(/^(\d{4})\.(\d{2})\.(\d{2})/, '$1-$2-$3'));
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function GameRow({ game }: { game: StoredGame }) {
  const badge = resultBadge(game);
  return (
    <li>
      <Link to={`/revisao/partida/${game.id}`} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-zinc-800/60">
        <span className={cn('w-20 shrink-0 rounded px-2 py-0.5 text-center text-xs font-medium', badge.className)}>{badge.text}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm text-zinc-100">
            <span className={cn(game.playerColor === 'white' && 'font-semibold')}>{game.white}</span>
            <span className="text-zinc-500"> vs </span>
            <span className={cn(game.playerColor === 'black' && 'font-semibold')}>{game.black}</span>
          </span>
          {game.opening && <span className="block truncate text-xs text-zinc-500">{game.opening}</span>}
        </span>
        <span className="hidden shrink-0 rounded bg-zinc-800 px-2 py-0.5 text-xs text-zinc-400 sm:inline">{SOURCE_LABELS[game.source] ?? game.source}</span>
        <span className="w-24 shrink-0 text-right text-xs text-zinc-500">{formatDate(game)}</span>
      </Link>
    </li>
  );
}

function EmptyGames() {
  return (
    <div className="py-6 text-center">
      <p className="text-sm text-zinc-400">Nenhuma partida salva ainda.</p>
      <div className="mt-3 flex justify-center gap-3 text-sm">
        <Link to="/jogar" className="text-accent-400 hover:underline">
          Jogar contra o Stockfish
        </Link>
        <span className="text-zinc-700">·</span>
        <Link to="/revisao" className="text-accent-400 hover:underline">
          Importar partidas
        </Link>
      </div>
    </div>
  );
}
