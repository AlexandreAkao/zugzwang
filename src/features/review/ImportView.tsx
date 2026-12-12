import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Button, Card, PageHeader, Spinner } from '../../components/ui.tsx';
import type { StoredGame } from '../../lib/games.ts';
import { formatDate } from './format.ts';
import { importGames, type ImportOutcome } from './importGames.ts';
import { fetchChessComGames, fetchLichessGames, type RemoteGame } from './importers.ts';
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
  const [report, setReport] = useState<Report | null>(null);
  const [names, setNames] = useState(() => loadProfile().usernames.join(', '));
  const usernames = () => names.split(',').map((s) => s.trim()).filter(Boolean);

  function saveNames() {
    saveProfile({ ...loadProfile(), usernames: usernames() });
  }

  return (
    <div>
      <PageHeader
        title="Importar partidas"
        subtitle="Suas partidas ficam salvas apenas neste navegador. Depois, abra cada uma para a revisão com o Stockfish."
        actions={<LinkButton to="/revisao">← Minhas partidas</LinkButton>}
      />

      <Card className="mb-4" title="Seus nomes de usuário">
        <p className="mb-2 text-sm text-zinc-400">
          Usados para descobrir com que cor você jogou cada partida (separe por vírgula). Os usuários do Lichess e do Chess.com
          abaixo são adicionados automaticamente.
        </p>
        <input value={names} onChange={(e) => setNames(e.target.value)} onBlur={saveNames} placeholder="ex.: meu_usuario, Meu Nome" className={inputCls} />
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
          example="ex.: DrNykterstein"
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
          example="ex.: hikaru"
          fetcher={(u, max, signal) => fetchChessComGames(u, { max, signal })}
          onImported={(user, games) => {
            const p = rememberUsername(user);
            saveProfile({ ...p, chesscom: user });
            setNames(p.usernames.join(', '));
            setReport({ source: `Chess.com (${user})`, outcome: importGames(games, 'chesscom', p.usernames), errors: [] });
          }}
        />
      </div>

      {report && <ImportReport report={report} />}
    </div>
  );
}

function PgnImport({ onImported, getUsernames }: { onImported: (o: ImportOutcome, errors: string[]) => void; getUsernames: () => string[] }) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const { games, errors } = parsePgnCollection(text);
    if (games.length === 0) {
      setError(errors[0] ?? 'Nenhuma partida encontrada no texto.');
      return;
    }
    onImported(importGames(games, 'pgn', getUsernames()), errors);
    setText('');
  }

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setText(await file.text());
    e.target.value = '';
  }

  return (
    <Card title="Colar PGN">
      <form onSubmit={submit} className="flex flex-col gap-2">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={9}
          placeholder={'[White "Você"]\n[Black "Adversário"]\n\n1. e4 e5 2. Nf3 Nc6 …\n\n(uma ou várias partidas)'}
          className={`${inputCls} font-mono text-xs`}
          aria-label="Texto do PGN"
        />
        <label className="inline-flex w-fit cursor-pointer items-center gap-2 rounded-md bg-zinc-800 px-3 py-1.5 text-xs text-zinc-200 hover:bg-zinc-700">
          📄 Abrir arquivo .pgn
          <input type="file" aria-label="Arquivo PGN" accept=".pgn,text/plain" onChange={onFile} className="sr-only" />
        </label>
        {error && <p className="text-sm text-red-300">{error}</p>}
        <Button type="submit" variant="primary" disabled={!text.trim()}>
          Importar PGN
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
      if (games.length === 0) setError(`Nenhuma partida encontrada para ${u} no ${props.site}.`);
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
          Nome de usuário no {props.site}
        </label>
        <input id={inputId} value={user} onChange={(e) => setUser(e.target.value)} placeholder={props.example} className={inputCls} />
        <label className="flex items-center gap-2 text-sm text-zinc-400">
          Partidas recentes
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
          {busy ? 'Buscando…' : `Importar do ${props.site}`}
        </Button>
        <p className="text-xs text-zinc-500">Usa a API pública do {props.site}; apenas partidas de xadrez padrão.</p>
      </form>
    </Card>
  );
}

function ImportReport({ report }: { report: Report }) {
  const { added, duplicates } = report.outcome;
  return (
    <Card className="mt-6" title={`Resultado — ${report.source}`}>
      <p className="text-sm text-zinc-200">
        {added.length === 0 ? 'Nenhuma partida nova.' : `${added.length} partida${added.length > 1 ? 's' : ''} importada${added.length > 1 ? 's' : ''}.`}
        {duplicates > 0 && ` ${duplicates} já estava${duplicates > 1 ? 'm' : ''} salva${duplicates > 1 ? 's' : ''}.`}
      </p>
      {report.errors.length > 0 && (
        <ul className="mt-2 list-disc pl-5 text-sm text-amber-300">
          {report.errors.slice(0, 10).map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      {added.some((g) => !g.playerColor) && (
        <p className="mt-2 text-sm text-amber-200">
          Algumas partidas ficaram sem a sua cor — informe seu nome de usuário acima ou escolha a cor em “Minhas partidas”.
        </p>
      )}
      {added.length > 0 && (
        <ul className="mt-3 divide-y divide-zinc-800">
          {added.slice(0, 50).map((g: StoredGame) => (
            <li key={g.id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
              <span className="w-24 text-zinc-400">{formatDate(g.playedAt ?? g.importedAt)}</span>
              <span className="min-w-48 flex-1">
                {g.white} × {g.black} <span className="text-zinc-500">· {displayOpening(g.opening ?? null)}</span>
              </span>
              <ResultBadge result={g.result} color={g.playerColor} />
              <LinkButton to={`/revisao/partida/${g.id}`} variant="primary">
                Revisar
              </LinkButton>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
