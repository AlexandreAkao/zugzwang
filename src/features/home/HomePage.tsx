import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Card } from '../../components/ui.tsx';
import { formatDate, useLocale, useMessages, type Locale } from '../../i18n/index.ts';
import { cn } from '../../lib/cn.ts';
import { displayPlayerName, listGames, type GameSource, type StoredGame } from '../../lib/games.ts';
import { paths } from '../../lib/paths.ts';
import { getOpeningsSummary } from '../openings/summary.ts';
import { displayOpening } from '../review/openings.ts';
import { getReviewSummary } from '../review/summary.ts';
import { getTacticsSummary } from '../tactics/summary.ts';
import { DataSection } from '../../components/DataSection.tsx';
import { useDocumentTitle } from '../../components/useDocumentTitle.ts';
import { homeMessages } from './messages.ts';

const SOURCE_LABELS: Record<GameSource, string> = {
  bot: 'Stockfish',
  lichess: 'Lichess',
  chesscom: 'Chess.com',
  pgn: 'PGN',
};

const QUICK_LINKS = [
  { to: paths.openings(), key: 'openings', icon: '📖' },
  { to: paths.tactics(), key: 'tactics', icon: '⚔️' },
  { to: paths.play(), key: 'play', icon: '♟' },
  { to: paths.review(), key: 'review', icon: '🔍' },
  { to: paths.analysis(), key: 'analysis', icon: '🧠' },
] as const;

function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

/** The review summary carries localized text (top weakness), so it is recomputed per locale. */
function loadReviewSummary(_locale: Locale) {
  return safe(getReviewSummary, { gamesReviewed: 0, avgAccuracy: null, blundersPerGame: null, mistakesToDrill: 0, topWeakness: null });
}

export default function HomePage() {
  useDocumentTitle();
  const [openings] = useState(() =>
    safe(getOpeningsSummary, { linesLearned: 0, linesTotal: 0, dueForReview: 0 }),
  );
  const locale = useLocale();
  const m = useMessages(homeMessages);
  const review = useMemo(() => loadReviewSummary(locale), [locale]);
  const [games] = useState(() => safe(listGames, []));
  const [tactics] = useState(() =>
    safe(getTacticsSummary, { rating: 1500, played: 0, solved: 0, streak: 0, bestStreak: 0, accuracy: null }),
  );
  const recent = games.slice(0, 6);
  const learnedPct = openings.linesTotal > 0 ? Math.round((openings.linesLearned / openings.linesTotal) * 100) : 0;

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden rounded-2xl border border-zinc-800 bg-gradient-to-br from-zinc-900 via-zinc-900 to-emerald-950/10 p-6 sm:p-8">
        <div className="pointer-events-none absolute -right-6 -top-10 select-none text-[11rem] leading-none text-white/5">♞</div>
        <h1 className="text-3xl font-semibold tracking-tight">{m.title}</h1>
        <p className="mt-2 max-w-xl text-zinc-400">{m.intro}</p>
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {QUICK_LINKS.map((l) => (
            <Link
              key={l.to}
              to={l.to}
              className="group rounded-xl border border-zinc-800 bg-zinc-950/60 p-4 transition-colors hover:border-accent-500/60"
            >
              <span className="text-2xl">{l.icon}</span>
              <span className="mt-2 block font-medium text-zinc-100 group-hover:text-accent-300">{m.quick[l.key].title}</span>
              <span className="mt-1 block text-sm text-zinc-500">{m.quick[l.key].text}</span>
            </Link>
          ))}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card
          title={m.openings.title}
          actions={
            <Link to={paths.openings()} className="text-sm text-accent-400 hover:underline">
              {m.openings.action}
            </Link>
          }
        >
          <div className="grid grid-cols-3 gap-3">
            <Stat label={m.openings.learned} value={`${openings.linesLearned}/${openings.linesTotal}`} />
            <Stat label={m.openings.due} value={String(openings.dueForReview)} highlight={openings.dueForReview > 0} />
            <Stat label={m.openings.progress} value={`${learnedPct}%`} />
          </div>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-zinc-800" aria-hidden>
            <div className="h-full rounded-full bg-accent-500 transition-all" style={{ width: `${learnedPct}%` }} />
          </div>
          {openings.dueForReview > 0 ? (
            <p className="mt-3 text-sm text-zinc-400">{m.openings.dueText(openings.dueForReview)}</p>
          ) : (
            <p className="mt-3 text-sm text-zinc-500">{m.openings.noneDue}</p>
          )}
        </Card>

        <Card
          title={m.tactics.title}
          actions={
            <Link to={paths.tactics()} className="text-sm text-accent-400 hover:underline">
              {m.tactics.action}
            </Link>
          }
        >
          <div className="grid grid-cols-3 gap-3">
            <Stat label={m.tactics.rating} value={String(tactics.rating)} />
            <Stat label={m.tactics.streak} value={String(tactics.streak)} highlight={tactics.streak >= 3} />
            <Stat label={m.tactics.accuracy} value={tactics.accuracy === null ? '—' : `${tactics.accuracy}%`} />
          </div>
          <p className="mt-4 text-sm text-zinc-400">
            {tactics.played === 0
              ? m.tactics.empty
              : m.tactics.summary(tactics.solved, tactics.played, tactics.bestStreak)}
          </p>
        </Card>

        <Card
          title={m.review.title}
          actions={
            <Link to={paths.review()} className="text-sm text-accent-400 hover:underline">
              {m.review.action}
            </Link>
          }
        >
          <div className="grid grid-cols-2 gap-3">
            <Stat label={m.review.reviewed} value={String(review.gamesReviewed)} />
            <Stat label={m.review.accuracy} value={review.avgAccuracy === null ? '—' : `${review.avgAccuracy.toFixed(1)}%`} />
            <Stat label={m.review.blunders} value={review.blundersPerGame === null ? '—' : review.blundersPerGame.toFixed(1)} />
            <Stat label={m.review.toDrill} value={String(review.mistakesToDrill)} highlight={review.mistakesToDrill > 0} />
          </div>
          <p className="mt-4 text-sm text-zinc-400">
            {review.topWeakness ? (
              <>
                {m.review.topWeakness} <span className="font-medium text-zinc-200">{review.topWeakness}</span>
              </>
            ) : review.gamesReviewed === 0 ? (
              m.review.empty
            ) : (
              m.review.noWeakness
            )}
          </p>
        </Card>
      </div>

      <Card
        title={m.recent.title}
        actions={
          games.length > recent.length ? (
            <Link to={paths.review()} className="text-sm text-accent-400 hover:underline">
              {m.recent.viewAll(games.length)}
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

      <DataSection gameCount={games.length} />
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

function resultBadge(game: StoredGame, m: (typeof homeMessages)['en']['recent']): { text: string; className: string } {
  if (game.result === '1/2-1/2') return { text: '½–½', className: 'bg-zinc-700 text-zinc-200' };
  if (game.result !== '1-0' && game.result !== '0-1') return { text: game.result || '*', className: 'bg-zinc-800 text-zinc-400' };
  if (!game.playerColor) return { text: game.result, className: 'bg-zinc-700 text-zinc-200' };
  const won = (game.result === '1-0') === (game.playerColor === 'white');
  return won
    ? { text: m.win, className: 'bg-accent-500/15 text-accent-300' }
    : { text: m.loss, className: 'bg-red-500/15 text-red-300' };
}

function gameDate(game: StoredGame, locale: Locale): string {
  const raw = game.playedAt ?? game.importedAt;
  const d = new Date(raw.replace(/^(\d{4})\.(\d{2})\.(\d{2})/, '$1-$2-$3'));
  return formatDate(d, { day: '2-digit', month: '2-digit', year: 'numeric' }, locale);
}

function GameRow({ game }: { game: StoredGame }) {
  const locale = useLocale();
  const m = useMessages(homeMessages).recent;
  const badge = resultBadge(game, m);
  return (
    <li>
      <Link to={paths.reviewGame(game.id)} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-zinc-800/60">
        <span className={cn('w-20 shrink-0 rounded px-2 py-0.5 text-center text-xs font-medium', badge.className)}>{badge.text}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm text-zinc-100">
            <span className={cn(game.playerColor === 'white' && 'font-semibold')}>{displayPlayerName(game.white, locale)}</span>
            <span className="text-zinc-500"> {m.vs} </span>
            <span className={cn(game.playerColor === 'black' && 'font-semibold')}>{displayPlayerName(game.black, locale)}</span>
          </span>
          {game.opening && (
            <span className="block truncate text-xs text-zinc-500">
              {/* Stored names may be pt-BR (detected from moves); pt-BR mode shows them as stored. */}
              {locale === 'en' ? displayOpening(game.opening, 'en') : game.opening}
            </span>
          )}
        </span>
        <span className="hidden shrink-0 rounded bg-zinc-800 px-2 py-0.5 text-xs text-zinc-400 sm:inline">{SOURCE_LABELS[game.source] ?? game.source}</span>
        <span className="w-24 shrink-0 text-right text-xs text-zinc-500">{gameDate(game, locale)}</span>
      </Link>
    </li>
  );
}

function EmptyGames() {
  const m = useMessages(homeMessages).recent;
  return (
    <div className="py-6 text-center">
      <p className="text-sm text-zinc-400">{m.empty}</p>
      <div className="mt-3 flex justify-center gap-3 text-sm">
        <Link to={paths.play()} className="text-accent-400 hover:underline">
          {m.playBot}
        </Link>
        <span className="text-zinc-700">·</span>
        <Link to={paths.review()} className="text-accent-400 hover:underline">
          {m.import}
        </Link>
      </div>
    </div>
  );
}
