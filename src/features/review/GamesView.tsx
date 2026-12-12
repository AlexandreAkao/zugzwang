import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, PageHeader } from '../../components/ui.tsx';
import { cn } from '../../lib/cn.ts';
import { deleteGame, listGames, updateGame, type StoredGame } from '../../lib/games.ts';
import { formatDate, percent } from './format.ts';
import { backfillOpenings, detectColors } from './importGames.ts';
import { displayOpening } from './openings.ts';
import { deleteReview, loadIndex, loadProfile, saveProfile } from './store.ts';
import type { ReviewIndexEntry } from './types.ts';
import { LinkButton, ResultBadge } from './ui.tsx';

type Filter = 'all' | 'pending' | 'reviewed';

const SOURCE_LABEL: Record<StoredGame['source'], string> = {
  pgn: 'PGN',
  lichess: 'Lichess',
  chesscom: 'Chess.com',
  bot: 'vs Stockfish',
};

export default function GamesView() {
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
        title="Minhas partidas"
        subtitle="Importe partidas e deixe o Stockfish mostrar onde você está errando."
        actions={
          <LinkButton to="/revisao/importar" variant="primary" className="h-10 px-4">
            Importar partidas
          </LinkButton>
        }
      />

      {games.length === 0 ? (
        <Card>
          <p className="text-zinc-300">Nenhuma partida ainda.</p>
          <p className="mt-1 text-sm text-zinc-400">
            Cole um PGN, importe do Lichess ou do Chess.com pelo nome de usuário, ou{' '}
            <Link to="/jogar" className="text-accent-400 hover:underline">
              jogue contra o Stockfish
            </Link>
            .
          </p>
          <LinkButton to="/revisao/importar" variant="primary" className="mt-4 h-10 px-4">
            Importar partidas
          </LinkButton>
        </Card>
      ) : (
        <>
          {noColor > 0 && <ColorDetectBox count={noColor} onDone={refresh} />}
          <div className="mb-3 flex flex-wrap items-center gap-2">
            {(
              [
                ['all', `Todas (${games.length})`],
                ['pending', `Não revisadas (${games.length - reviewedCount})`],
                ['reviewed', `Revisadas (${reviewedCount})`],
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
                  <th className="px-3 py-2 font-medium">Data</th>
                  <th className="px-3 py-2 font-medium">Partida</th>
                  <th className="px-3 py-2 font-medium">Resultado</th>
                  <th className="px-3 py-2 font-medium">Abertura</th>
                  <th className="px-3 py-2 font-medium">Você</th>
                  <th className="px-3 py-2 font-medium">Status</th>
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
  const acc = entry ? (game.playerColor ? entry.accuracy[game.playerColor] : null) : null;
  const myBlunders = entry && game.playerColor ? entry.counts[game.playerColor].blunder : null;
  return (
    <tr className="border-t border-zinc-800/80 hover:bg-zinc-900/40">
      <td className="whitespace-nowrap px-3 py-2 text-zinc-400">
        {formatDate(game.playedAt ?? game.importedAt)}
        <div className="text-xs text-zinc-600">{SOURCE_LABEL[game.source]}</div>
      </td>
      <td className="px-3 py-2">
        <span className={cn(game.playerColor === 'white' && 'font-semibold text-accent-300')}>{game.white}</span>
        <span className="mx-1 text-zinc-500">×</span>
        <span className={cn(game.playerColor === 'black' && 'font-semibold text-accent-300')}>{game.black}</span>
      </td>
      <td className="px-3 py-2">
        <ResultBadge result={game.result} color={game.playerColor} />
      </td>
      <td className="max-w-56 truncate px-3 py-2 text-zinc-300" title={displayOpening(game.opening ?? null)}>
        {displayOpening(game.opening ?? null)}
      </td>
      <td className="px-3 py-2">
        <select
          aria-label="Sua cor nesta partida"
          className="rounded-md border border-zinc-700 bg-zinc-900 px-1.5 py-1 text-xs text-zinc-100"
          value={game.playerColor ?? ''}
          onChange={(e) => {
            const v = e.target.value;
            updateGame(game.id, { playerColor: v === 'white' || v === 'black' ? v : null });
            onChange();
          }}
        >
          <option value="">—</option>
          <option value="white">Brancas</option>
          <option value="black">Pretas</option>
        </select>
      </td>
      <td className="whitespace-nowrap px-3 py-2">
        {entry ? (
          <span className="text-emerald-300">
            Revisada
            {acc !== null && <span className="ml-1 text-zinc-300">· {percent(acc)}</span>}
            {myBlunders ? <span className="ml-1 text-red-300">· {myBlunders} blunder{myBlunders > 1 ? 's' : ''}</span> : null}
          </span>
        ) : (
          <span className="text-zinc-500">Não revisada</span>
        )}
      </td>
      <td className="whitespace-nowrap px-3 py-2 text-right">
        <LinkButton to={`/revisao/partida/${game.id}`} variant={entry ? 'secondary' : 'primary'}>
          {entry ? 'Ver revisão' : 'Revisar'}
        </LinkButton>
        <Button
          size="sm"
          variant="ghost"
          className="ml-1"
          aria-label="Excluir partida"
          title="Excluir partida"
          onClick={() => {
            if (!window.confirm('Excluir esta partida e sua análise?')) return;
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
  const [names, setNames] = useState(() => loadProfile().usernames.join(', '));
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <Card className="mb-4 border-amber-900/50 bg-amber-950/20">
      <p className="text-sm text-amber-200">
        {count === 1 ? '1 partida está' : `${count} partidas estão`} sem a sua cor definida — elas não entram em “Onde estou errando”.
        Informe seus nomes de usuário (separados por vírgula) ou escolha a cor na tabela.
      </p>
      <form
        className="mt-2 flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const usernames = names.split(',').map((s) => s.trim()).filter(Boolean);
          saveProfile({ ...loadProfile(), usernames });
          const n = detectColors(usernames);
          setMsg(n > 0 ? `Cor detectada em ${n} partida${n > 1 ? 's' : ''}.` : 'Nenhuma partida corresponde a esses nomes.');
          onDone();
        }}
      >
        <input
          value={names}
          onChange={(e) => setNames(e.target.value)}
          placeholder="ex.: meu_usuario, Meu Nome"
          className="min-w-64 flex-1 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-sm"
        />
        <Button type="submit" size="sm">
          Detectar minha cor
        </Button>
      </form>
      {msg && <p className="mt-2 text-xs text-zinc-300">{msg}</p>}
    </Card>
  );
}
