import { Link } from 'react-router-dom';
import { Card, EmptyState, LinkButton } from '../../components/ui/index.ts';
import { useLocale, useMessages } from '../../i18n/index.ts';
import { cn } from '../../lib/cn.ts';
import { displayPlayerName, type StoredGame } from '../../lib/games.ts';
import { paths } from '../../lib/paths.ts';
import { formatDate } from '../review/format.ts';
import { displayOpening } from '../review/openings.ts';
import { ResultBadge, SourceBadge } from '../review/ui.tsx';
import { homeMessages } from './messages.ts';

const SHOWN = 6;

/** The six most recent games, each a link to its review. */
export function RecentGames({ games }: { games: StoredGame[] }) {
  const m = useMessages(homeMessages).recent;
  const recent = games.slice(0, SHOWN);
  return (
    <Card
      title={m.title}
      actions={
        games.length > SHOWN ? (
          <LinkButton to={paths.review()} variant="link">
            {m.viewAll(games.length)}
          </LinkButton>
        ) : undefined
      }
    >
      {recent.length === 0 ? (
        <EmptyState
          bare
          title={m.empty}
          description={m.emptyText}
          action={
            <LinkButton to={paths.play()} size="sm">
              {m.playBot}
            </LinkButton>
          }
          secondaryAction={
            <LinkButton to={paths.reviewImport()} size="sm">
              {m.import}
            </LinkButton>
          }
        />
      ) : (
        <ul className="divide-y divide-line">
          {recent.map((g) => (
            <GameRow key={g.id} game={g} />
          ))}
        </ul>
      )}
    </Card>
  );
}

function GameRow({ game }: { game: StoredGame }) {
  const locale = useLocale();
  const m = useMessages(homeMessages).recent;
  return (
    <li>
      <Link
        to={paths.reviewGame(game.id)}
        className="-mx-2 flex items-center gap-2 rounded-control px-2 py-2.5 transition-colors duration-150 hover:bg-surface-2 sm:gap-3"
      >
        <span className="shrink-0 sm:min-w-[7rem]">
          <ResultBadge result={game.result} color={game.playerColor} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-fg">
            <span className={cn(game.playerColor === 'white' && 'font-semibold')}>{displayPlayerName(game.white, locale)}</span>
            <span className="text-fg-muted"> {m.vs} </span>
            <span className={cn(game.playerColor === 'black' && 'font-semibold')}>{displayPlayerName(game.black, locale)}</span>
          </span>
          {game.opening && (
            <span className="block truncate text-xs text-fg-muted">
              {/* Stored names may be pt-BR (detected from moves); pt-BR mode shows them as stored. */}
              {locale === 'en' ? displayOpening(game.opening, 'en') : game.opening}
            </span>
          )}
        </span>
        <span className="hidden shrink-0 sm:inline-flex">
          <SourceBadge game={game} />
        </span>
        <span className="shrink-0 text-right text-xs tabular-nums text-fg-muted sm:w-24">
          {formatDate(game.playedAt ?? game.importedAt, locale)}
        </span>
      </Link>
    </li>
  );
}
