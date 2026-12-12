import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Board, type BoardMove } from '../../components/Board.tsx';
import { Button, Card, PageHeader, Spinner } from '../../components/ui.tsx';
import { getEngine } from '../../engine/index.ts';
import { cn } from '../../lib/cn.ts';
import { displaySan, formatSanLine, START_FEN, uciToMove } from '../../lib/chess.ts';
import { saveGame } from '../../lib/games.ts';
import { loadJSON, removeKey, saveJSON } from '../../lib/storage.ts';
import {
  buildPgn,
  outcomeOf,
  playerNames,
  replay,
  resignOutcome,
  takebackPlies,
  verdict,
  type BotGame,
  type GameOutcome,
  type PlayerColor,
} from './game.ts';
import { BOT_LEVELS, getLevel } from './levels.ts';

const CURRENT_KEY = 'play:current';
const PREFS_KEY = 'play:prefs';
const MIN_BOT_DELAY_MS = 350;
const BOARD_MAX_WIDTH = 'min(100%, 640px, calc(100vh - 15rem))';

type ColorChoice = PlayerColor | 'random';

interface Prefs {
  color: ColorChoice;
  levelId: number;
}

interface Finished extends GameOutcome {
  gameId: string;
  pgn: string;
}

export default function PlayPage() {
  const [game, setGame] = useState<BotGame | null>(() => loadJSON<BotGame | null>(CURRENT_KEY, null));
  const [finished, setFinished] = useState<Finished | null>(null);

  // Persist the in-progress game; clear it once finished or abandoned.
  useEffect(() => {
    if (game && !finished) saveJSON(CURRENT_KEY, game);
    else removeKey(CURRENT_KEY);
  }, [game, finished]);

  if (!game) {
    return (
      <Setup
        onStart={(g) => {
          setFinished(null);
          setGame(g);
        }}
      />
    );
  }
  return (
    <Match
      key={game.startedAt}
      game={game}
      finished={finished}
      onChange={setGame}
      onFinish={setFinished}
      onNewGame={() => {
        setFinished(null);
        setGame(null);
      }}
    />
  );
}

function Setup({ onStart }: { onStart: (game: BotGame) => void }) {
  const [prefs, setPrefs] = useState<Prefs>(() => loadJSON<Prefs>(PREFS_KEY, { color: 'white', levelId: 3 }));

  function start() {
    saveJSON(PREFS_KEY, prefs);
    const playerColor: PlayerColor = prefs.color === 'random' ? (Math.random() < 0.5 ? 'white' : 'black') : prefs.color;
    onStart({ playerColor, levelId: prefs.levelId, moves: [], startedAt: new Date().toISOString() });
  }

  const colorOptions: Array<{ value: ColorChoice; label: string; icon: string }> = [
    { value: 'white', label: 'Brancas', icon: '♔' },
    { value: 'random', label: 'Aleatório', icon: '⚄' },
    { value: 'black', label: 'Pretas', icon: '♚' },
  ];

  return (
    <div>
      <PageHeader title="Jogar" subtitle="Jogue contra o Stockfish e depois revise a partida." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className="pointer-events-none opacity-60" style={{ maxWidth: BOARD_MAX_WIDTH }}>
          <Board fen={START_FEN} orientation={prefs.color === 'black' ? 'black' : 'white'} />
        </div>
        <Card title="Nova partida">
          <p className="mb-2 text-sm text-zinc-400">Jogar com</p>
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Cor">
            {colorOptions.map((o) => (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={prefs.color === o.value}
                onClick={() => setPrefs((p) => ({ ...p, color: o.value }))}
                className={cn(
                  'flex flex-col items-center gap-1 rounded-lg border px-3 py-3 text-sm transition-colors',
                  prefs.color === o.value
                    ? 'border-accent-500 bg-accent-500/10 text-white'
                    : 'border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700',
                )}
              >
                <span className="text-2xl leading-none">{o.icon}</span>
                {o.label}
              </button>
            ))}
          </div>

          <p className="mb-2 mt-5 text-sm text-zinc-400">Nível</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-2" role="radiogroup" aria-label="Nível">
            {BOT_LEVELS.map((l) => (
              <button
                key={l.id}
                type="button"
                role="radio"
                aria-checked={prefs.levelId === l.id}
                onClick={() => setPrefs((p) => ({ ...p, levelId: l.id }))}
                className={cn(
                  'rounded-lg border px-3 py-2 text-left transition-colors',
                  prefs.levelId === l.id
                    ? 'border-accent-500 bg-accent-500/10'
                    : 'border-zinc-800 bg-zinc-950 hover:border-zinc-700',
                )}
              >
                <span className="block text-sm font-medium text-zinc-100">
                  {l.id}. {l.name}
                </span>
                <span className="block text-xs text-zinc-500">{l.rating}</span>
              </button>
            ))}
          </div>

          <Button variant="primary" className="mt-6 w-full" onClick={start}>
            Começar partida
          </Button>
        </Card>
      </div>
    </div>
  );
}

interface MatchProps {
  game: BotGame;
  finished: Finished | null;
  onChange: (game: BotGame) => void;
  onFinish: (finished: Finished) => void;
  onNewGame: () => void;
}

function Match({ game, finished, onChange, onFinish, onNewGame }: MatchProps) {
  const navigate = useNavigate();
  const [engineError, setEngineError] = useState<string | null>(null);
  const chess = useMemo(() => replay(game.moves), [game.moves]);
  const fen = chess.fen();
  const level = getLevel(game.levelId);
  const names = playerNames(game);
  const playerTurn = chess.turn() === game.playerColor[0];
  const botTurn = !finished && !playerTurn && !chess.isGameOver();
  const history = useMemo(() => chess.history({ verbose: true }), [chess]);
  const last = history.length ? history[history.length - 1] : null;

  function commit(uci: string): boolean {
    const next = replay(game.moves);
    try {
      next.move(uciToMove(uci));
    } catch {
      return false;
    }
    const nextGame: BotGame = { ...game, moves: [...game.moves, uci] };
    onChange(nextGame);
    const outcome = outcomeOf(next);
    if (outcome) finish(nextGame, outcome);
    return true;
  }

  function finish(g: BotGame, outcome: GameOutcome) {
    const pgn = buildPgn(g, outcome);
    const n = playerNames(g);
    const saved = saveGame({
      pgn,
      white: n.white,
      black: n.black,
      result: outcome.result,
      playerColor: g.playerColor,
      source: 'bot',
      playedAt: g.startedAt,
      opening: null,
    });
    onFinish({ ...outcome, gameId: saved.id, pgn });
  }

  // Bot's move.
  const movesKey = game.moves.join(' ');
  useEffect(() => {
    if (!botTurn) return;
    let cancelled = false;
    const engine = getEngine();
    const startedAt = Date.now();
    const position = replay(game.moves);
    const randomPick = Math.random() < level.randomness;
    const request: Promise<string | null> = randomPick
      ? Promise.resolve(randomMove(position))
      : engine.bestMove(position.fen(), level.options);
    request
      .then(async (uci) => {
        const elapsed = Date.now() - startedAt;
        if (elapsed < MIN_BOT_DELAY_MS) await new Promise((r) => setTimeout(r, MIN_BOT_DELAY_MS - elapsed));
        if (cancelled || !uci) return;
        setEngineError(null);
        commit(uci);
      })
      .catch((err: Error) => {
        if (!cancelled) setEngineError(err.message || 'Erro no motor');
      });
    return () => {
      cancelled = true;
      if (!randomPick) engine.stop();
    };
    // commit/game are captured for this exact position (movesKey).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [botTurn, movesKey]);

  function onMove(move: BoardMove): boolean {
    if (finished || !playerTurn) return false;
    return commit(`${move.from}${move.to}${move.promotion ?? ''}`);
  }

  const undo = takebackPlies(game);
  function takeback() {
    if (!undo || finished) return;
    onChange({ ...game, moves: game.moves.slice(0, game.moves.length - undo) });
  }

  function resign() {
    if (finished || !window.confirm('Tem certeza de que deseja desistir?')) return;
    finish(game, resignOutcome(game.playerColor));
  }

  function newGame() {
    if (!finished && game.moves.length > 0 && !window.confirm('Abandonar a partida atual? Ela não será salva.')) return;
    onNewGame();
  }

  const sans = history.map((m) => displaySan(m.san));
  const v = finished ? verdict(finished.result, game.playerColor) : null;

  return (
    <div>
      <PageHeader
        title="Jogar"
        subtitle={`Você joga de ${game.playerColor === 'white' ? 'brancas' : 'pretas'} contra o Stockfish — nível ${level.id} (${level.name}, ${level.rating}).`}
        actions={
          <Button size="sm" onClick={newGame}>
            Nova partida
          </Button>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div style={{ maxWidth: BOARD_MAX_WIDTH }} className="w-full">
          <PlayerTag name={game.playerColor === 'white' ? names.black : names.white} active={!finished && chess.turn() !== game.playerColor[0]} thinking={botTurn} />
          <Board
            fen={fen}
            orientation={game.playerColor}
            onMove={onMove}
            interactive={!finished && playerTurn}
            lastMove={last ? { from: last.from, to: last.to } : null}
          />
          <PlayerTag name={game.playerColor === 'white' ? names.white : names.black} active={!finished && playerTurn} />
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          {finished ? (
            <Card className={cn(v === 'win' && 'border-accent-500/60', v === 'loss' && 'border-red-500/50')}>
              <p className="text-xs uppercase tracking-wide text-zinc-500">Fim de partida · {finished.result}</p>
              <h2 className="mt-1 text-2xl font-semibold" data-testid="game-verdict">
                {v === 'win' ? 'Você venceu!' : v === 'loss' ? 'Você perdeu' : 'Empate'}
              </h2>
              <p className="mt-1 text-sm text-zinc-400">{finished.reason}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button variant="primary" onClick={() => navigate(`/revisao/partida/${finished.gameId}`)}>
                  Revisar partida
                </Button>
                <Button onClick={() => navigate(`/analise?pgn=${encodeURIComponent(finished.pgn)}`)}>Abrir na análise</Button>
                <Button variant="ghost" onClick={onNewGame}>
                  Nova partida
                </Button>
              </div>
            </Card>
          ) : (
            <Card>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm" data-testid="turn-status">
                  {botTurn ? (
                    <>
                      <Spinner className="h-4 w-4" /> <span className="text-zinc-300">Stockfish está pensando…</span>
                    </>
                  ) : (
                    <span className="font-medium text-accent-400">Sua vez{chess.inCheck() ? ' — xeque!' : ''}</span>
                  )}
                </div>
                <div className="flex gap-2">
                  <Button size="sm" onClick={takeback} disabled={!undo} title="Desfazer seu último lance">
                    ↶ Voltar lance
                  </Button>
                  <Button size="sm" variant="danger" onClick={resign} disabled={game.moves.length < 2}>
                    Desistir
                  </Button>
                </div>
              </div>
              {engineError && <p className="mt-2 text-sm text-red-400">{engineError}</p>}
            </Card>
          )}

          <Card title="Lances">
            {sans.length === 0 ? (
              <p className="text-sm text-zinc-500">{playerTurn ? 'Faça o primeiro lance.' : 'Aguardando o Stockfish…'}</p>
            ) : (
              <p className="max-h-72 overflow-y-auto font-mono text-sm leading-relaxed text-zinc-300">{formatSanLine(START_FEN, sans)}</p>
            )}
          </Card>

          <p className="text-xs text-zinc-500">
            Dica: as partidas terminadas ficam salvas neste navegador e aparecem em{' '}
            <Link to="/revisao" className="text-accent-400 hover:underline">
              Revisão
            </Link>
            .
          </p>
        </div>
      </div>
    </div>
  );
}

function PlayerTag({ name, active, thinking }: { name: string; active: boolean; thinking?: boolean }) {
  return (
    <div className="flex items-center gap-2 py-2 text-sm">
      <span className={cn('h-2 w-2 rounded-full', active ? 'bg-accent-400' : 'bg-zinc-700')} />
      <span className={cn('font-medium', active ? 'text-zinc-100' : 'text-zinc-400')}>{name}</span>
      {thinking && <span className="text-xs text-zinc-500">pensando…</span>}
    </div>
  );
}

function randomMove(chess: ReturnType<typeof replay>): string | null {
  const moves = chess.moves({ verbose: true });
  if (moves.length === 0) return null;
  const m = moves[Math.floor(Math.random() * moves.length)];
  return `${m.from}${m.to}${m.promotion ?? ''}`;
}
