import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, PageHeader } from '../../components/ui.tsx';
import { requestConfirm } from '../../components/ui/index.ts';
import { useLocale, useMessages } from '../../i18n/index.ts';
import { cn } from '../../lib/cn.ts';
import { deleteGame, listGames, updateGame, type StoredGame } from '../../lib/games.ts';
import { paths } from '../../lib/paths.ts';
import { formatDate, percent, playerName } from './format.ts';
import { backfillOpenings, detectColors } from './importGames.ts';
import { LABELS } from './labels.ts';
import { COMMON, GAMES } from './messages.ts';
import { displayOpening } from './openings.ts';
import { deleteReview, loadIndex, loadProfile, saveProfile } from './store.ts';
import type { ReviewIndexEntry } from './types.ts';
import { LinkButton, ResultBadge } from './ui.tsx';

type Filter = 'all' | 'pending' | 'reviewed';

/** Brand names (same in every locale). */
const SOURCE_LABEL: Record<StoredGame['source'], string> = {
  pgn: 'PGN',
  lichess: 'Lichess',
  chesscom: 'Chess.com',
  bot: 'vs Stockfish',
};

export default function GamesView() {
  const t = useMessages(GAMES);
  const c = useMessages(COMMON);
  const [games, setGames] = useState<StoredGame[]>(() => {
    backfillOpenings(); // idempotent: names games saved without an opening, repairs old Chess.com names
    return listGames();
  });
  const [index, setIndex] = useState<Record<string, ReviewIndexEntry>>(() => loadIndex());
  const [filter, setFilter] = useState<Filter>('all');
  const refresh = () => {
    setGames(listGames());
    setIndex(loadIndex());
  };

  const shown = useMemo(
    () => games.filter((g) => (filter === 'all' ? true : filter === 'reviewed' ? !!index[g.id] : !index[g.id])),
    [games, index, filter],
  );
  const reviewedCount = games.filter((g) => index[g.id]).length;
  const noColor = games.filter((g) => !g.playerColor).length;

  return (
    <div>
      <PageHeader
        title={t.title}
        subtitle={t.subtitle}
        actions={
          <LinkButton to={paths.reviewImport()} variant="primary" className="h-10 px-4">
            {c.importGames}
          </LinkButton>
        }
      />

      {games.length === 0 ? (
        <Card>
          <p className="text-zinc-300">{t.empty}</p>
          <p className="mt-1 text-sm text-zinc-400">
            {t.emptyBefore}
            <Link to={paths.play()} className="text-accent-400 hover:underline">
              {t.emptyLink}
            </Link>
            {t.emptyAfter}
          </p>
          <LinkButton to={paths.reviewImport()} variant="primary" className="mt-4 h-10 px-4">
            {c.importGames}
          </LinkButton>
        </Card>
      ) : (
        <>
          {noColor > 0 && <ColorDetectBox count={noColor} onDone={refresh} />}
          <div className="mb-3 flex flex-wrap items-center gap-2">
            {(
              [
                ['all', t.filterAll(games.length)],
                ['pending', t.filterPending(games.length - reviewedCount)],
                ['reviewed', t.filterReviewed(reviewedCount)],
              ] as [Filter, string][]
            ).map(([f, label]) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={cn(
                  'rounded-md px-3 py-1.5 text-sm',
                  filter === f ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100',
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="overflow-x-auto rounded-xl border border-zinc-800">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-zinc-900/80 text-left text-xs uppercase tracking-wide text-zinc-400">
                <tr>
                  <th className="px-3 py-2 font-medium">{t.colDate}</th>
                  <th className="px-3 py-2 font-medium">{t.colGame}</th>
                  <th className="px-3 py-2 font-medium">{t.colResult}</th>
                  <th className="px-3 py-2 font-medium">{t.colOpening}</th>
                  <th className="px-3 py-2 font-medium">{t.colYou}</th>
                  <th className="px-3 py-2 font-medium">{t.colStatus}</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {shown.map((g) => (
                  <GameRow key={g.id} game={g} entry={index[g.id]} onChange={refresh} />
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function GameRow({ game, entry, onChange }: { game: StoredGame; entry: ReviewIndexEntry | undefined; onChange: () => void }) {
  const t = useMessages(GAMES);
  const c = useMessages(COMMON);
  const l = useMessages(LABELS);
  const locale = useLocale();
  const opening = displayOpening(game.opening ?? null, locale);
  const acc = entry ? (game.playerColor ? entry.accuracy[game.playerColor] : null) : null;
  const myBlunders = entry && game.playerColor ? entry.counts[game.playerColor].blunder : null;
  return (
    <tr className="border-t border-zinc-800/80 hover:bg-zinc-900/40">
      <td className="whitespace-nowrap px-3 py-2 text-zinc-400">
        {formatDate(game.playedAt ?? game.importedAt, locale)}
        <div className="text-xs text-zinc-600">{SOURCE_LABEL[game.source]}</div>
      </td>
      <td className="px-3 py-2">
        <span className={cn(game.playerColor === 'white' && 'font-semibold text-accent-300')}>{playerName(game.white, locale)}</span>
        <span className="mx-1 text-zinc-500">×</span>
        <span className={cn(game.playerColor === 'black' && 'font-semibold text-accent-300')}>{playerName(game.black, locale)}</span>
      </td>
      <td className="px-3 py-2">
        <ResultBadge result={game.result} color={game.playerColor} />
      </td>
      <td className="max-w-56 truncate px-3 py-2 text-zinc-300" title={opening}>
        {opening}
      </td>
      <td className="px-3 py-2">
        <select
          aria-label={t.colorAria}
          className="rounded-md border border-zinc-700 bg-zinc-900 px-1.5 py-1 text-xs text-zinc-100"
          value={game.playerColor ?? ''}
          onChange={(e) => {
            const v = e.target.value;
            updateGame(game.id, { playerColor: v === 'white' || v === 'black' ? v : null });
            onChange();
          }}
        >
          <option value="">—</option>
          <option value="white">{l.color.white}</option>
          <option value="black">{l.color.black}</option>
        </select>
      </td>
      <td className="whitespace-nowrap px-3 py-2">
        {entry ? (
          <span className="text-emerald-300">
            {t.reviewed}
            {acc !== null && <span className="ml-1 text-zinc-300">· {percent(acc, 1, locale)}</span>}
            {myBlunders ? <span className="ml-1 text-red-300">· {t.blunders(myBlunders)}</span> : null}
          </span>
        ) : (
          <span className="text-zinc-500">{t.notReviewed}</span>
        )}
      </td>
      <td className="whitespace-nowrap px-3 py-2 text-right">
        <LinkButton to={paths.reviewGame(game.id)} variant={entry ? 'secondary' : 'primary'}>
          {entry ? t.viewReview : c.review}
        </LinkButton>
        <Button
          size="sm"
          variant="ghost"
          className="ml-1"
          aria-label={t.deleteGame}
          title={t.deleteGame}
          onClick={async () => {
            const ok = await requestConfirm({
              title: t.deleteGame,
              description: t.confirmDelete,
              confirmLabel: t.deleteGame,
              tone: 'danger',
            });
            if (!ok) return;
            deleteReview(game.id);
            deleteGame(game.id);
            onChange();
          }}
        >
          🗑
        </Button>
      </td>
    </tr>
  );
}

function ColorDetectBox({ count, onDone }: { count: number; onDone: () => void }) {
  const t = useMessages(GAMES);
  const c = useMessages(COMMON);
  const [names, setNames] = useState(() => loadProfile().usernames.join(', '));
  /** Games whose color was detected by the last submit (null = not submitted yet). */
  const [detected, setDetected] = useState<number | null>(null);
  return (
    <Card className="mb-4 border-amber-900/50 bg-amber-950/20">
      <p className="text-sm text-amber-200">
        {t.noColor(count)}
      </p>
      <form
        className="mt-2 flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const usernames = names.split(',').map((s) => s.trim()).filter(Boolean);
          saveProfile({ ...loadProfile(), usernames });
          const n = detectColors(usernames);
          setDetected(n);
          onDone();
        }}
      >
        <input
          value={names}
          onChange={(e) => setNames(e.target.value)}
          placeholder={c.usernamesPlaceholder}
          className="min-w-64 flex-1 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-sm"
        />
        <Button type="submit" size="sm">
          {t.detectColor}
        </Button>
      </form>
      {detected !== null && <p className="mt-2 text-xs text-zinc-300">{t.colorDetected(detected)}</p>}
    </Card>
  );
}
