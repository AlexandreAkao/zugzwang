import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertIcon,
  Button,
  Card,
  Checkbox,
  DeleteIcon,
  EmptyState,
  FeedbackBox,
  GamesIcon,
  IconButton,
  LinkButton,
  requestConfirm,
  SegmentedControl,
  Select,
  toast,
} from '../../components/ui.tsx';
import { useLocale, useMessages, type Locale } from '../../i18n/index.ts';
import { cn } from '../../lib/cn.ts';
import { deleteGame, deleteGames, listGames, type StoredGame } from '../../lib/games.ts';
import { paths } from '../../lib/paths.ts';
import { DESKTOP_QUERY, useMediaQuery } from '../../lib/useMediaQuery.ts';
import { entryFor } from './chances.ts';
import { formatDate, percent, playerName } from './format.ts';
import { HeaderActions } from './HeaderActions.tsx';
import { backfillOpenings, detectColors } from './importGames.ts';
import { LABELS } from './labels.ts';
import { COMMON, GAMES } from './messages.ts';
import { displayOpening } from './openings.ts';
import { deleteReview, deleteReviews, loadIndex, loadProfile, saveProfile, setPlayerColor } from './store.ts';
import type { ReviewIndexEntry } from './types.ts';
import { INPUT_CLASS, ResultBadge, SourceBadge, TabIntro } from './ui.tsx';

type Filter = 'all' | 'pending' | 'reviewed';

/** What a game's row or card shows and does: the table and the cards share it. */
interface GameItemProps {
  game: StoredGame;
  entry: ReviewIndexEntry | undefined;
  /** The user set the game's colour; storage is already updated. */
  onChange: () => void;
  /** The game was deleted from storage. */
  onDeleted: () => void;
  /** Ticked for a bulk delete. */
  selected: boolean;
  onSelect: (selected: boolean) => void;
}

export default function GamesView() {
  const t = useMessages(GAMES);
  const c = useMessages(COMMON);
  const desktop = useMediaQuery(DESKTOP_QUERY);
  const [games, setGames] = useState<StoredGame[]>(() => {
    backfillOpenings(); // idempotent: names games saved without an opening, repairs old Chess.com names
    return listGames();
  });
  const [index, setIndex] = useState<Record<string, ReviewIndexEntry>>(() => loadIndex());
  const [filter, setFilter] = useState<Filter>('all');
  /** Ids ticked for a bulk delete; always a subset of the games the filter shows. */
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  /** Games whose colour the last detection found (null = none ran yet). */
  const [detected, setDetected] = useState<number | null>(null);
  const listRef = useRef<HTMLElement>(null);
  // Set when the focused control is about to leave the page (a deleted game's button, the colour
  // box's submit): the list takes focus once the change is on screen. That runs after the confirm
  // dialog has handed focus back to its opener, so the list keeps it.
  const focusListAfterRender = useRef(false);

  useEffect(() => {
    if (!focusListAfterRender.current) return;
    focusListAfterRender.current = false;
    listRef.current?.focus();
  });

  const shown = useMemo(
    () => games.filter((g) => filter === 'all' || (filter === 'reviewed') === !!entryFor(index, g)),
    [games, index, filter],
  );

  const refresh = () => {
    const next = listGames();
    setGames(next);
    setIndex(loadIndex());
    // A game deleted from its own row leaves the selection with it.
    setSelected((prev) => {
      const alive = new Set(next.map((g) => g.id));
      const kept = [...prev].filter((id) => alive.has(id));
      return kept.length === prev.size ? prev : new Set(kept);
    });
  };
  const handleDeleted = () => {
    focusListAfterRender.current = true;
    refresh();
    toast(t.deleted);
  };
  /** A filter change drops the selection: "all" always means what is on screen, never a hidden game. */
  const changeFilter = (next: Filter) => {
    setFilter(next);
    setSelected(new Set());
  };
  const toggle = (id: string, on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  const clearSelection = () => setSelected(new Set());
  /** Deletes the games and their reviews; the button that asked is gone, so the list takes focus. */
  const removeGames = (ids: string[]) => {
    deleteReviews(ids);
    deleteGames(ids);
    focusListAfterRender.current = true;
    refresh();
    toast(t.deletedCount(ids.length));
  };
  async function deleteSelected() {
    const ids = shown.filter((g) => selected.has(g.id)).map((g) => g.id);
    if (ids.length === 0) return;
    const ok = await requestConfirm({
      title: t.deleteCount(ids.length),
      description: t.confirmDeleteSelected(ids.length),
      confirmLabel: t.deleteCount(ids.length),
      tone: 'danger',
    });
    if (!ok) return;
    removeGames(ids);
  }
  async function deleteAll() {
    // Every stored game, whatever the filter shows; the dialog says how many.
    const ids = listGames().map((g) => g.id);
    if (ids.length === 0) return;
    const ok = await requestConfirm({
      title: t.deleteAllTitle,
      description: t.confirmDeleteAll(ids.length),
      confirmLabel: t.deleteCount(ids.length),
      tone: 'danger',
    });
    if (!ok) return;
    removeGames(ids);
  }
  const handleColorSet = () => {
    // A colour set by hand makes the last detection result stale.
    setDetected(null);
    refresh();
  };
  const handleDetected = (count: number) => {
    setDetected(count);
    // The warning box goes away with the last game that lacks a colour, and its submit button with it.
    if (listGames().every((g) => g.playerColor)) focusListAfterRender.current = true;
    refresh();
  };

  const reviewedCount = games.filter((g) => entryFor(index, g)).length;
  const noColor = games.filter((g) => !g.playerColor).length;
  const selectedCount = shown.filter((g) => selected.has(g.id)).length;
  const allSelected = shown.length > 0 && selectedCount === shown.length;
  const items = shown.map((game) => ({
    game,
    entry: entryFor(index, game),
    onChange: handleColorSet,
    onDeleted: handleDeleted,
    selected: selected.has(game.id),
    onSelect: (on: boolean) => toggle(game.id, on),
  }));

  return (
    <div>
      <HeaderActions>
        <LinkButton to={paths.reviewImport()} variant="primary" size="sm">
          {c.importGames}
        </LinkButton>
      </HeaderActions>
      <TabIntro>{t.subtitle}</TabIntro>

      <section ref={listRef} tabIndex={-1} aria-label={t.title} className="flex flex-col gap-4">
        {noColor > 0 && <ColorDetectBox count={noColor} onDetected={handleDetected} />}
        {/* Outside the box: the box unmounts once every game has a colour, and the result must stay.
            `sr-only`, not `hidden`, while empty: a live region must be in the tree before its text changes. */}
        <p role="status" className="text-fg-muted empty:sr-only">
          {detected !== null && t.colorDetected(detected)}
        </p>

        {games.length === 0 ? (
          <EmptyState
            icon={GamesIcon}
            title={t.empty}
            titleAs="h2"
            description={t.emptyHint}
            action={
              <LinkButton to={paths.reviewImport()} variant="primary">
                {c.importGames}
              </LinkButton>
            }
            secondaryAction={<LinkButton to={paths.play()}>{t.playBot}</LinkButton>}
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <SegmentedControl<Filter>
                aria-label={t.filterLabel}
                value={filter}
                onChange={changeFilter}
                options={[
                  { value: 'all', label: t.filterAll(games.length) },
                  { value: 'pending', label: t.filterPending(games.length - reviewedCount) },
                  { value: 'reviewed', label: t.filterReviewed(reviewedCount) },
                ]}
              />
              <Button variant="secondary" size="sm" icon={DeleteIcon} onClick={deleteAll}>
                {t.deleteAll}
              </Button>
            </div>
            {/* min-h matches the small buttons, so the row keeps its height while nothing is selected. */}
            <div className="flex min-h-8 flex-wrap items-center gap-3">
              <Checkbox
                label={t.selectAll}
                checked={allSelected}
                indeterminate={selectedCount > 0 && !allSelected}
                disabled={shown.length === 0}
                onChange={(e) => setSelected(e.target.checked ? new Set(shown.map((g) => g.id)) : new Set())}
              />
              {selectedCount > 0 && (
                <>
                  <Button variant="danger" size="sm" icon={DeleteIcon} onClick={deleteSelected}>
                    {t.deleteSelected(selectedCount)}
                  </Button>
                  <Button variant="ghost" size="sm" onClick={clearSelection}>
                    {t.clearSelection}
                  </Button>
                </>
              )}
            </div>
            {shown.length === 0 ? (
              <EmptyState title={t.noneInFilter} titleAs="h2" />
            ) : desktop ? (
              <GamesTable items={items} />
            ) : (
              <GameCards items={items} />
            )}
          </>
        )}
      </section>
    </div>
  );
}

function GamesTable({ items }: { items: GameItemProps[] }) {
  const t = useMessages(GAMES);
  const locale = useLocale();
  return (
    <div className="overflow-x-auto rounded-card border border-line bg-surface">
      <table className="w-full min-w-[760px]">
        <thead className="border-b border-line text-left text-fg-muted">
          <tr>
            <th className="w-10 px-3 py-2">
              <span className="sr-only">{t.colSelect}</span>
            </th>
            <th className="px-3 py-2 font-medium">{t.colDate}</th>
            <th className="px-3 py-2 font-medium">{t.colGame}</th>
            <th className="px-3 py-2 font-medium">{t.colResult}</th>
            <th className="px-3 py-2 font-medium">{t.colOpening}</th>
            <th className="px-3 py-2 font-medium">{t.colYou}</th>
            <th className="px-3 py-2 font-medium">{t.colStatus}</th>
            <th className="px-3 py-2">
              <span className="sr-only">{t.colActions}</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {items.map((item) => (
            <tr key={item.game.id}>
              <td className="px-3 py-2">
                <SelectBox {...item} />
              </td>
              <td className="whitespace-nowrap px-3 py-2 text-fg-muted">
                <div>{gameDate(item.game, locale)}</div>
                <SourceBadge game={item.game} />
              </td>
              <td className="px-3 py-2">
                <Players game={item.game} />
              </td>
              <td className="whitespace-nowrap px-3 py-2">
                <ResultBadge result={item.game.result} color={item.game.playerColor} />
              </td>
              <td className="min-w-40 px-3 py-2">{gameOpening(item.game, locale)}</td>
              <td className="px-3 py-2">
                <ColorSelect {...item} className="w-28" />
              </td>
              {/* The status may wrap so the actions keep their one line within 1024px. */}
              <td className="px-3 py-2">
                <ReviewStatus {...item} />
              </td>
              <td className="whitespace-nowrap px-3 py-2">
                <GameActions {...item} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function GameCards({ items }: { items: GameItemProps[] }) {
  const locale = useLocale();
  return (
    <ul className="flex flex-col gap-4">
      {items.map((item) => (
        <li key={item.game.id}>
          <Card as="div" padding="sm" className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1">
                <SelectBox {...item} />
                <Players game={item.game} />
              </span>
              <ResultBadge result={item.game.result} color={item.game.playerColor} />
            </div>
            <p>{gameOpening(item.game, locale)}</p>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-fg-muted">
              <span>{gameDate(item.game, locale)}</span>
              <SourceBadge game={item.game} />
              <ReviewStatus {...item} />
            </div>
            <div className="flex items-center justify-between gap-2">
              <ColorSelect {...item} className="w-32" />
              <GameActions {...item} />
            </div>
          </Card>
        </li>
      ))}
    </ul>
  );
}

function gameDate(game: StoredGame, locale: Locale): string {
  return formatDate(game.playedAt ?? game.importedAt, locale);
}

function gameOpening(game: StoredGame, locale: Locale): string {
  return displayOpening(game.opening ?? null, locale);
}

/** The row's tick for a bulk delete, named after the players for screen readers. */
function SelectBox({ game, selected, onSelect }: GameItemProps) {
  const t = useMessages(GAMES);
  const locale = useLocale();
  return (
    <Checkbox
      label={<span className="sr-only">{t.selectGame(playerName(game.white, locale), playerName(game.black, locale))}</span>}
      checked={selected}
      onChange={(e) => onSelect(e.target.checked)}
    />
  );
}

/** "White × Black", the user's side in the accent. */
function Players({ game }: { game: StoredGame }) {
  const locale = useLocale();
  return (
    <span>
      <span className={cn(game.playerColor === 'white' && 'font-semibold text-accent-text')}>{playerName(game.white, locale)}</span>
      <span className="mx-1 text-fg-muted">×</span>
      <span className={cn(game.playerColor === 'black' && 'font-semibold text-accent-text')}>{playerName(game.black, locale)}</span>
    </span>
  );
}

function ReviewStatus({ game, entry }: GameItemProps) {
  const t = useMessages(GAMES);
  const locale = useLocale();
  if (!entry) return <span className="text-fg-muted">{t.notReviewed}</span>;
  const accuracy = game.playerColor ? entry.accuracy[game.playerColor] : null;
  const blunders = game.playerColor ? entry.counts[game.playerColor].blunder : 0;
  return (
    // A wrapping flex row, so a narrow table cell breaks between the parts and never inside one.
    // Every part opens with a "·"; the row is pulled left by one separator and clipped, so the part
    // that starts a line, the first one included, shows none.
    <span className="block overflow-hidden text-success-text">
      <span className="-ml-3 flex flex-wrap">
        <StatusPart>{t.reviewed}</StatusPart>
        {accuracy !== null && <StatusPart className="tabular-nums text-fg">{percent(accuracy, 1, locale)}</StatusPart>}
        {blunders > 0 && <StatusPart className="tabular-nums text-danger-text">{t.blunders(blunders)}</StatusPart>}
      </span>
    </span>
  );
}

/**
 * One part of the review status, after its "·", which screen readers skip. `data-clip-separator`
 * tells the capture script's "labels whole" check that this glyph is clipped out of view on purpose.
 */
function StatusPart({ className, children }: { className?: string; children: string }) {
  return (
    <span className={cn('whitespace-nowrap', className)}>
      <span aria-hidden="true" data-clip-separator="" className="inline-block w-3 text-center">
        ·
      </span>
      {children}
    </span>
  );
}

function ColorSelect({ game, onChange, className }: GameItemProps & { className?: string }) {
  const t = useMessages(GAMES);
  const l = useMessages(LABELS);
  return (
    <Select
      aria-label={t.colorAria}
      controlSize="sm"
      className={className}
      value={game.playerColor ?? ''}
      onChange={(e) => {
        const v = e.target.value;
        setPlayerColor(game.id, v === 'white' || v === 'black' ? v : null);
        onChange();
      }}
    >
      <option value="">—</option>
      <option value="white">{l.color.white}</option>
      <option value="black">{l.color.black}</option>
    </Select>
  );
}

/** Review link and delete button. */
function GameActions({ game, entry, onDeleted }: GameItemProps) {
  const t = useMessages(GAMES);
  const c = useMessages(COMMON);
  return (
    <div className="flex items-center justify-end gap-1">
      <LinkButton to={paths.reviewGame(game.id)} size="sm" variant={entry ? 'secondary' : 'primary'}>
        {entry ? t.viewReview : c.review}
      </LinkButton>
      <IconButton
        icon={DeleteIcon}
        aria-label={t.deleteGame}
        size="sm"
        variant="ghost"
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
          onDeleted();
        }}
      />
    </div>
  );
}

function ColorDetectBox({ count, onDetected }: { count: number; onDetected: (count: number) => void }) {
  const t = useMessages(GAMES);
  const c = useMessages(COMMON);
  const fieldId = useId();
  const [names, setNames] = useState(() => loadProfile().usernames.join(', '));
  return (
    <FeedbackBox tone="warning" icon={AlertIcon}>
      <p>{t.noColor(count)}</p>
      <form
        className="mt-3 flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const usernames = names.split(',').map((s) => s.trim()).filter(Boolean);
          saveProfile({ ...loadProfile(), usernames });
          onDetected(detectColors(usernames));
        }}
      >
        <div className="flex min-w-48 flex-1 flex-col gap-1">
          <label htmlFor={fieldId} className="font-medium">
            {t.usernamesLabel}
          </label>
          <input
            id={fieldId}
            value={names}
            onChange={(e) => setNames(e.target.value)}
            placeholder={c.usernamesPlaceholder}
            className={INPUT_CLASS}
          />
        </div>
        <Button type="submit">{t.detectColor}</Button>
      </form>
    </FeedbackBox>
  );
}
