import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, PageHeader, Stat } from '../../components/ui/index.ts';
import { formatDate, useLocale, useMessages, type Locale } from '../../i18n/index.ts';
import { cn } from '../../lib/cn.ts';
import { displayPlayerName, type GameSource, type StoredGame } from '../../lib/games.ts';
import { paths } from '../../lib/paths.ts';
import { fixed, percent } from '../review/format.ts';
import { displayOpening } from '../review/openings.ts';
import { DataSection } from '../../components/DataSection.tsx';
import { homeMessages } from './messages.ts';
import { TrainingCard } from './TrainingCard.tsx';
import { isFirstVisit, loadToday, todayLabel } from './today.ts';

const SOURCE_LABELS: Record<GameSource, string> = {
  bot: 'Stockfish',
  lichess: 'Lichess',
  chesscom: 'Chess.com',
  pgn: 'PGN',
};

export default function HomePage() {
  const [data] = useState(loadToday);
  const locale = useLocale();
  const m = useMessages(homeMessages);
  const { review, tactics, games } = data;
  const serious = review.seriousPerGame;
  const recent = games.slice(0, 6);

  return (
    <div className="space-y-6">
      <PageHeader title={m.title} subtitle={todayLabel(new Date(), locale)} />

      <div className="space-y-4">
        <TrainingCard data={data} />
        {!isFirstVisit(data) && (
          <div className="grid gap-4 sm:grid-cols-3">
            <Stat label={m.stats.accuracy} value={percent(review.avgAccuracy, 1, locale)} hint={m.stats.accuracyHint} />
            <Stat label={m.stats.rating} value={tactics.rating} hint={m.stats.streak(tactics.streak)} />
            <Stat
              label={m.stats.serious}
              value={serious === null ? '—' : fixed(serious, 1, locale)}
              hint={m.stats.seriousHint}
              tone={serious !== null && serious > 1 ? 'danger' : 'neutral'}
            />
          </div>
        )}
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
