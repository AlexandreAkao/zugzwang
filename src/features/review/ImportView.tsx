import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Button, Card, FeedbackBox, ImportIcon, LinkButton, Select } from '../../components/ui.tsx';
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
import { INPUT_CLASS, ResultBadge, TabIntro } from './ui.tsx';

interface Report {
  source: string;
  outcome: ImportOutcome;
  errors: string[];
}

/** A form's last error. `attempt` changes on every failure, so a repeated error is a new alert. */
interface FormError {
  message: string;
  attempt: number;
}

function useFormError() {
  const [error, setError] = useState<FormError | null>(null);
  // A counter outside the state: a clear and a show batched into one render still get a new attempt.
  const attempts = useRef(0);
  return {
    error,
    show: (message: string) => setError({ message, attempt: ++attempts.current }),
    clear: () => setError(null),
  };
}

/** The error under a form. Keyed by attempt: a new node is announced even when the text repeats. */
function FormErrorBox({ error }: { error: FormError | null }) {
  if (!error) return null;
  return (
    <FeedbackBox key={error.attempt} tone="danger" role="alert">
      {error.message}
    </FeedbackBox>
  );
}

export default function ImportView() {
  const t = useMessages(IMPORT);
  const c = useMessages(COMMON);
  const usernamesTitleId = useId();
  const usernamesHelpId = useId();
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
      <TabIntro>{t.subtitle}</TabIntro>

      {/* The card's visible title names the field. */}
      <Card className="mb-4" title={<span id={usernamesTitleId}>{t.usernamesTitle}</span>}>
        <p id={usernamesHelpId} className="mb-2 text-fg-muted">
          {t.usernamesHelp}
        </p>
        <input
          value={names}
          onChange={(e) => setNames(e.target.value)}
          onBlur={saveNames}
          placeholder={c.usernamesPlaceholder}
          aria-labelledby={usernamesTitleId}
          aria-describedby={usernamesHelpId}
          className={INPUT_CLASS}
        />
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

/**
 * The PGN field: monospace, and on desktop it grows from a 10rem basis to fill the card, so the three
 * cards of the row end level. Not INPUT_CLASS: its fixed height and text size would fight these, and
 * `cn` only joins classes, it does not resolve conflicts.
 */
const PGN_FIELD_CLASS =
  'w-full resize-y rounded-control border border-line bg-surface px-3 py-2 font-mono text-xs text-fg placeholder:text-fg-muted ' +
  'focus:border-line-strong lg:min-h-40 lg:grow lg:basis-40';

/** A file input dressed as a small secondary button; the ring shows while the hidden input has focus. */
const FILE_BUTTON_CLASS =
  'inline-flex h-8 w-fit cursor-pointer items-center gap-2 rounded-control border border-line bg-surface-2 px-3 text-sm ' +
  'font-medium text-fg transition-colors duration-150 hover:border-line-strong ' +
  'focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent';

function PgnImport({ onImported, getUsernames }: { onImported: (o: ImportOutcome, errors: string[]) => void; getUsernames: () => string[] }) {
  const t = useMessages(IMPORT);
  const [text, setText] = useState('');
  const { error, show, clear } = useFormError();

  function submit(e: FormEvent) {
    e.preventDefault();
    const { games, errors } = parsePgnCollection(text);
    if (games.length === 0) {
      show(errors[0] ?? t.noGamesInText);
      return;
    }
    clear();
    const outcome = importGames(games, 'pgn', getUsernames());
    onImported(outcome, errors);
    if (!outcome.failed) setText('');
  }

  function edit(value: string) {
    setText(value);
    clear();
  }

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    edit(await file.text());
    e.target.value = '';
  }

  return (
    <Card title={t.pasteTitle} className="flex flex-col">
      <form onSubmit={submit} className="flex flex-1 flex-col gap-2">
        <textarea
          value={text}
          onChange={(e) => edit(e.target.value)}
          rows={9}
          placeholder={t.pgnPlaceholder}
          className={PGN_FIELD_CLASS}
          aria-label={t.pgnAria}
        />
        <label className={FILE_BUTTON_CLASS}>
          <ImportIcon size={16} aria-hidden="true" />
          {t.openFile}
          <input type="file" aria-label={t.fileAria} accept=".pgn,text/plain" onChange={onFile} className="sr-only" />
        </label>
        <FormErrorBox error={error} />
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
  const { error, show, clear } = useFormError();
  const ctrl = useRef<AbortController | null>(null);
  useEffect(() => () => ctrl.current?.abort(), []);
  const inputId = useId();

  async function submit(e: FormEvent) {
    e.preventDefault();
    const u = user.trim();
    if (!u) return;
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setBusy(true);
    clear();
    try {
      const games = await props.fetcher(u, max, c.signal);
      if (c.signal.aborted) return;
      if (games.length === 0) show(t.noGamesFor(u, props.site));
      else props.onImported(u, games);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      show(err instanceof Error ? err.message : String(err));
    } finally {
      if (ctrl.current === c) setBusy(false);
    }
  }

  return (
    <Card title={props.site}>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <label htmlFor={inputId} className="font-medium">
            {t.usernameOn(props.site)}
          </label>
          <input
            id={inputId}
            value={user}
            onChange={(e) => {
              setUser(e.target.value);
              clear();
            }}
            placeholder={props.example}
            className={INPUT_CLASS}
          />
        </div>
        <Select label={t.recentGames} controlSize="sm" className="w-32" value={max} onChange={(e) => setMax(Number(e.target.value))}>
          {[10, 20, 50].map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </Select>
        <FormErrorBox error={error} />
        <Button type="submit" variant="primary" loading={busy} disabled={!user.trim()}>
          {busy ? t.fetching : t.importFrom(props.site)}
        </Button>
        <p className="text-fg-muted">{t.publicApi(props.site)}</p>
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
      {failed > 0 && (
        <p role="alert" className="text-danger-text">
          {t.failed(failed)}
        </p>
      )}
      {(!failed || added.length > 0 || duplicates > 0) && (
        <p role="status">
          {t.added(added.length)}
          {duplicates > 0 && t.duplicates(duplicates)}
        </p>
      )}
      {report.errors.length > 0 && (
        <ul className="mt-2 list-disc pl-5 text-warning-text">
          {report.errors.slice(0, 10).map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      {added.some((g) => !g.playerColor) && <p className="mt-2 text-warning-text">{t.someNoColor}</p>}
      {added.length > 0 && (
        <ul className="mt-3 divide-y divide-line">
          {added.slice(0, 50).map((g: StoredGame) => (
            <li key={g.id} className="flex flex-wrap items-center gap-3 py-2">
              <span className="w-24 text-fg-muted">{formatDate(g.playedAt ?? g.importedAt, locale)}</span>
              <span className="min-w-48 flex-1">
                {playerName(g.white, locale)} × {playerName(g.black, locale)}{' '}
                <span className="text-fg-muted">· {displayOpening(g.opening ?? null, locale)}</span>
              </span>
              <ResultBadge result={g.result} color={g.playerColor} />
              <LinkButton to={paths.reviewGame(g.id)} size="sm" variant="primary">
                {c.review}
              </LinkButton>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
