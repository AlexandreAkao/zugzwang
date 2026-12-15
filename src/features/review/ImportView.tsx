import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Button, Card, PageHeader, Spinner } from '../../components/ui.tsx';
import { useLocale, useMessages } from '../../i18n/index.ts';
import type { StoredGame } from '../../lib/games.ts';
import { paths } from '../../lib/paths.ts';
import { REDUCED_MOTION_QUERY } from '../../lib/useMediaQuery.ts';
import { formatDate, playerName } from './format.ts';
import { importGames, type ImportOutcome } from './importGames.ts';
import { fetchChessComGames, fetchLichessGames, type RemoteGame } from './importers.ts';
import { COMMON, IMPORT } from './messages.ts';
import { displayOpening } from './openings.ts';
import { parsePgnCollection } from './pgn.ts';
import { loadProfile, rememberUsername, saveProfile } from './store.ts';
import { LinkButton, ResultBadge } from './ui.tsx';

interface Report {
  source: string;
  outcome: ImportOutcome;
  errors: string[];
}

const inputCls = 'w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500';

export default function ImportView() {
  const t = useMessages(IMPORT);
  const c = useMessages(COMMON);
  const [report, setReport] = useState<Report | null>(null);
  const [names, setNames] = useState(() => loadProfile().usernames.join(', '));
  const usernames = () => names.split(',').map((s) => s.trim()).filter(Boolean);

  const reportRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = reportRef.current;
    if (!element) return;
    element.focus({ preventScroll: true });
    const reducedMotion = window.matchMedia?.(REDUCED_MOTION_QUERY).matches;
    element.scrollIntoView?.({ behavior: reducedMotion ? 'instant' : 'smooth', block: 'start' });
  }, [report]);

  function saveNames() {
    saveProfile({ ...loadProfile(), usernames: usernames() });
  }

  return (
    <div>
      <PageHeader
        title={t.title}
        subtitle={t.subtitle}
        actions={<LinkButton to={paths.review()}>{t.back}</LinkButton>}
      />

      <Card className="mb-4" title={t.usernamesTitle}>
        <p className="mb-2 text-sm text-zinc-400">{t.usernamesHelp}</p>
        <input value={names} onChange={(e) => setNames(e.target.value)} onBlur={saveNames} placeholder={c.usernamesPlaceholder} className={inputCls} />
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <PgnImport
          onImported={(outcome, errors) => setReport({ source: 'PGN', outcome, errors })}
          getUsernames={() => {
            saveNames();
            return usernames();
          }}
        />
        <RemoteImport
          site="Lichess"
          initialUser={loadProfile().lichess}
          example={t.example('DrNykterstein')}
          fetcher={(u, max, signal) => fetchLichessGames(u, { max, signal })}
          onImported={(user, games) => {
            const p = rememberUsername(user);
            saveProfile({ ...p, lichess: user });
            setNames(p.usernames.join(', '));
            setReport({ source: `Lichess (${user})`, outcome: importGames(games, 'lichess', p.usernames), errors: [] });
          }}
        />
        <RemoteImport
          site="Chess.com"
          initialUser={loadProfile().chesscom}
          example={t.example('hikaru')}
          fetcher={(u, max, signal) => fetchChessComGames(u, { max, signal })}
          onImported={(user, games) => {
            const p = rememberUsername(user);
            saveProfile({ ...p, chesscom: user });
            setNames(p.usernames.join(', '));
            setReport({ source: `Chess.com (${user})`, outcome: importGames(games, 'chesscom', p.usernames), errors: [] });
          }}
        />
      </div>

      {report && (
        <section ref={reportRef} tabIndex={-1} aria-label={t.resultTitle(report.source)} className="mt-6 scroll-mt-16">
          <ImportReport report={report} />
        </section>
      )}
    </div>
  );
}

function PgnImport({ onImported, getUsernames }: { onImported: (o: ImportOutcome, errors: string[]) => void; getUsernames: () => string[] }) {
  const t = useMessages(IMPORT);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const { games, errors } = parsePgnCollection(text);
    if (games.length === 0) {
      setError(errors[0] ?? t.noGamesInText);
      return;
    }
    const outcome = importGames(games, 'pgn', getUsernames());
    onImported(outcome, errors);
    if (!outcome.failed) setText('');
  }

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setText(await file.text());
    e.target.value = '';
  }

  return (
    <Card title={t.pasteTitle}>
      <form onSubmit={submit} className="flex flex-col gap-2">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={9}
          placeholder={t.pgnPlaceholder}
          className={`${inputCls} font-mono text-xs`}
          aria-label={t.pgnAria}
        />
        <label className="inline-flex w-fit cursor-pointer items-center gap-2 rounded-md bg-zinc-800 px-3 py-1.5 text-xs text-zinc-200 hover:bg-zinc-700">
          {t.openFile}
          <input type="file" aria-label={t.fileAria} accept=".pgn,text/plain" onChange={onFile} className="sr-only" />
        </label>
        {error && <p className="text-sm text-red-300">{error}</p>}
        <Button type="submit" variant="primary" disabled={!text.trim()}>
          {t.importPgn}
        </Button>
      </form>
    </Card>
  );
}

function RemoteImport(props: {
  site: string;
  initialUser: string;
  example: string;
  fetcher: (user: string, max: number, signal: AbortSignal) => Promise<RemoteGame[]>;
  onImported: (user: string, games: RemoteGame[]) => void;
}) {
  const t = useMessages(IMPORT);
  const [user, setUser] = useState(props.initialUser);
  const [max, setMax] = useState(20);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ctrl = useRef<AbortController | null>(null);
  useEffect(() => () => ctrl.current?.abort(), []);
  const inputId = `user-${props.site.toLowerCase().replace(/[^a-z0-9]/g, '')}`;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const u = user.trim();
    if (!u) return;
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setBusy(true);
    setError(null);
    try {
      const games = await props.fetcher(u, max, c.signal);
      if (c.signal.aborted) return;
      if (games.length === 0) setError(t.noGamesFor(u, props.site));
      else props.onImported(u, games);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      if (ctrl.current === c) setBusy(false);
    }
  }

  return (
    <Card title={props.site}>
      <form onSubmit={submit} className="flex flex-col gap-2">
        <label className="text-sm text-zinc-400" htmlFor={inputId}>
          {t.usernameOn(props.site)}
        </label>
        <input id={inputId} value={user} onChange={(e) => setUser(e.target.value)} placeholder={props.example} className={inputCls} />
        <label className="flex items-center gap-2 text-sm text-zinc-400">
          {t.recentGames}
          <select value={max} onChange={(e) => setMax(Number(e.target.value))} className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-zinc-100">
            {[10, 20, 50].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        {error && <p className="text-sm text-red-300">{error}</p>}
        <Button type="submit" variant="primary" disabled={busy || !user.trim()}>
          {busy ? <Spinner className="h-4 w-4" /> : null}
          {busy ? t.fetching : t.importFrom(props.site)}
        </Button>
        <p className="text-xs text-zinc-500">{t.publicApi(props.site)}</p>
      </form>
    </Card>
  );
}

function ImportReport({ report }: { report: Report }) {
  const t = useMessages(IMPORT);
  const c = useMessages(COMMON);
  const locale = useLocale();
  const { added, duplicates, failed } = report.outcome;
  return (
    <Card as="div" title={t.resultTitle(report.source)}>
      {failed > 0 && <p role="alert" className="text-sm text-danger">{t.failed(failed)}</p>}
      {(!failed || added.length > 0 || duplicates > 0) && (
        <p role="status" className="text-sm text-zinc-200">
          {t.added(added.length)}
          {duplicates > 0 && t.duplicates(duplicates)}
        </p>
      )}
      {report.errors.length > 0 && (
        <ul className="mt-2 list-disc pl-5 text-sm text-amber-300">
          {report.errors.slice(0, 10).map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      {added.some((g) => !g.playerColor) && (
        <p className="mt-2 text-sm text-amber-200">
          {t.someNoColor}
        </p>
      )}
      {added.length > 0 && (
        <ul className="mt-3 divide-y divide-zinc-800">
          {added.slice(0, 50).map((g: StoredGame) => (
            <li key={g.id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
              <span className="w-24 text-zinc-400">{formatDate(g.playedAt ?? g.importedAt, locale)}</span>
              <span className="min-w-48 flex-1">
                {playerName(g.white, locale)} × {playerName(g.black, locale)} <span className="text-zinc-500">· {displayOpening(g.opening ?? null, locale)}</span>
              </span>
              <ResultBadge result={g.result} color={g.playerColor} />
              <LinkButton to={paths.reviewGame(g.id)} variant="primary">
                {c.review}
              </LinkButton>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
