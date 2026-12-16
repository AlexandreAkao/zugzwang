import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Board, type BoardMove } from '../../components/Board.tsx';
import { BoardWorkspace, type WorkspaceSection } from '../../components/BoardWorkspace.tsx';
import {
  Button,
  FeedbackBox,
  PageHeader,
  Radio,
  requestConfirm,
  SegmentedControl,
  type FeedbackBoxProps,
  type SegmentedOption,
} from '../../components/ui.tsx';
import { UndoIcon } from '../../components/ui/icons.ts';
import { getEngine } from '../../engine/index.ts';
import { tx, useLocale, useMessages } from '../../i18n/index.ts';
import { cn } from '../../lib/cn.ts';
import { displaySan, formatSanLine, gameOverReason, START_FEN, uciToMove } from '../../lib/chess.ts';
import { saveGame } from '../../lib/games.ts';
import { playMoveSound } from '../../lib/moveSound.ts';
import { paths } from '../../lib/paths.ts';
import { loadJSON, removeKey, saveJSON } from '../../lib/storage.ts';
import { DESKTOP_QUERY, useMediaQuery } from '../../lib/useMediaQuery.ts';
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
import { gameMessages, playMessages } from './messages.ts';

const CURRENT_KEY = 'play:current';
const PREFS_KEY = 'play:prefs';
const MIN_BOT_DELAY_MS = 350;

type ColorChoice = PlayerColor | 'random';

interface Prefs {
  color: ColorChoice;
  levelId: number;
}

interface Finished extends GameOutcome {
  gameId: string | null;
  pgn: string;
  resigned: boolean;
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
          // On a phone Start follows the levels: open the match at the top, with the board in view.
          window.scrollTo(0, 0);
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
  const locale = useLocale();
  const m = useMessages(playMessages);
  const desktop = useMediaQuery(DESKTOP_QUERY);
  const [prefs, setPrefs] = useState<Prefs>(() => loadJSON<Prefs>(PREFS_KEY, { color: 'white', levelId: 3 }));

  function start() {
    saveJSON(PREFS_KEY, prefs);
    const playerColor: PlayerColor = prefs.color === 'random' ? (Math.random() < 0.5 ? 'white' : 'black') : prefs.color;
    onStart({ playerColor, levelId: prefs.levelId, moves: [], startedAt: new Date().toISOString() });
  }

  const startButton = (
    <Button variant="primary" onClick={start}>
      {m.start}
    </Button>
  );

  const colorOptions: SegmentedOption<ColorChoice>[] = [
    { value: 'white', label: m.colors.white },
    { value: 'random', label: m.colors.random },
    { value: 'black', label: m.colors.black },
  ];

  const setup = (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <p className="text-sm text-fg-muted">{m.playAs}</p>
        <SegmentedControl<ColorChoice>
          aria-label={m.color}
          options={colorOptions}
          value={prefs.color}
          onChange={(color) => setPrefs((p) => ({ ...p, color }))}
        />
      </div>
      <div className="flex flex-col gap-1">
        <p className="text-sm text-fg-muted">{m.level}</p>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={m.level}>
          {BOT_LEVELS.map((l) => {
            const selected = prefs.levelId === l.id;
            const select = () => setPrefs((p) => ({ ...p, levelId: l.id }));
            return (
              // The whole tile takes a pointer click; the radio inside stays the only keyboard and screen reader control.
              <div
                key={l.id}
                onClick={select}
                className={cn(
                  'cursor-pointer rounded-control border px-3 py-2 transition-colors duration-150',
                  selected ? 'border-accent bg-accent-soft' : 'border-line hover:border-line-strong',
                )}
              >
                <Radio
                  name="level"
                  value={l.id}
                  checked={selected}
                  onChange={select}
                  label={`${l.id}. ${tx(l.name, locale)}`}
                  description={<span className="tabular-nums">{l.rating}</span>}
                />
              </div>
            );
          })}
        </div>
      </div>
      {/* On a phone, Start follows the choices it confirms; on desktop it sits in the panel footer. */}
      {!desktop && <div>{startButton}</div>}
    </div>
  );

  return (
    <div>
      <PageHeader title={m.title} subtitle={m.setupSubtitle} />
      <BoardWorkspace
        board={<Board fen={START_FEN} orientation={prefs.color === 'black' ? 'black' : 'white'} />}
        announcement=""
        actions={desktop ? startButton : undefined}
        panelLabel={m.title}
        sections={[{ key: 'setup', label: m.newGame, content: setup }]}
        active="setup"
        onChange={() => {}}
      />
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

type MatchSection = 'game' | 'moves';

const VERDICT_TONE = { win: 'success', loss: 'danger', draw: 'neutral' } as const satisfies Record<
  ReturnType<typeof verdict>,
  FeedbackBoxProps['tone']
>;

function Match({ game, finished, onChange, onFinish, onNewGame }: MatchProps) {
  const navigate = useNavigate();
  const locale = useLocale();
  const m = useMessages(playMessages);
  const [section, setSection] = useState<MatchSection>('game');
  const [engineFailure, setEngineFailure] = useState<{ message: string } | 'retry' | null>(null);
  const retrying = engineFailure === 'retry';
  const engineError = retrying ? null : engineFailure;
  /** A confirmation is open. Unlike the browser's native prompt it doesn't block, so the bot is held until it's answered. */
  const [confirming, setConfirming] = useState(false);
  const chess = useMemo(() => replay(game.moves), [game.moves]);
  const fen = chess.fen();
  const level = getLevel(game.levelId);
  const names = playerNames(game, locale);
  const playerTurn = chess.turn() === game.playerColor[0];
  const botTurn = !finished && !playerTurn && !chess.isGameOver();
  const history = useMemo(() => chess.history({ verbose: true }), [chess]);
  const last = history.length ? history[history.length - 1] : null;

  function commit(uci: string): string | null {
    const next = replay(game.moves);
    let san: string;
    try {
      san = next.move(uciToMove(uci)).san;
    } catch {
      return null;
    }
    const nextGame: BotGame = { ...game, moves: [...game.moves, uci] };
    onChange(nextGame);
    const outcome = outcomeOf(next);
    if (outcome) finish(nextGame, outcome, false);
    return san;
  }

  function finish(g: BotGame, outcome: GameOutcome, resigned: boolean) {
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
    onFinish({ ...outcome, gameId: saved?.id ?? null, pgn, resigned });
  }

  // Each match is a new game for the engine (Match remounts per game, keyed by
  // startedAt). Declared before the bot effect so it is queued first.
  useEffect(() => {
    getEngine()
      .newGame()
      .catch(() => undefined); // a broken engine surfaces through bestMove
  }, []);

  // Bot's move.
  const movesKey = game.moves.join(' ');
  useEffect(() => {
    if (!botTurn || confirming || engineError) return;
    let cancelled = false;
    const engine = getEngine();
    const startedAt = Date.now();
    const position = replay(game.moves);
    const randomPick = !retrying && Math.random() < level.randomness;
    // The whole game goes to the engine so the bot sees repetitions (a BotGame starts from the initial position).
    const history = { start: 'startpos', moves: game.moves };
    const request: Promise<string | null> = randomPick
      ? Promise.resolve(randomMove(position))
      : engine.bestMove(position.fen(), { ...level.options, history });
    request
      .then(async (uci) => {
        const elapsed = Date.now() - startedAt;
        if (elapsed < MIN_BOT_DELAY_MS) await new Promise((r) => setTimeout(r, MIN_BOT_DELAY_MS - elapsed));
        if (cancelled || !uci) return;
        setEngineFailure(null);
        const san = commit(uci);
        if (san) playMoveSound(san);
      })
      .catch((err: Error) => {
        if (!cancelled) setEngineFailure({ message: err.message });
      });
    return () => {
      cancelled = true;
      if (!randomPick) engine.stop();
    };
    // commit/game are captured for this exact position (movesKey).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [botTurn, movesKey, confirming, retrying, engineError]);

  function onMove(move: BoardMove): boolean {
    if (finished || !playerTurn) return false;
    return commit(`${move.from}${move.to}${move.promotion ?? ''}`) !== null;
  }

  const undo = takebackPlies(game);
  function takeback() {
    if (!undo || finished) return;
    setEngineFailure(null);
    onChange({ ...game, moves: game.moves.slice(0, game.moves.length - undo) });
  }

  async function ask(options: Parameters<typeof requestConfirm>[0]): Promise<boolean> {
    setConfirming(true);
    const ok = await requestConfirm(options);
    setConfirming(false);
    return ok;
  }

  async function resign() {
    if (finished) return;
    const ok = await ask({ title: m.resign, description: m.confirmResign, confirmLabel: m.resign, tone: 'danger' });
    if (!ok) return;
    finish(game, resignOutcome(game.playerColor), true);
  }

  async function newGame() {
    if (!finished && game.moves.length > 0) {
      const ok = await ask({ title: m.newGame, description: m.confirmAbandon, confirmLabel: m.newGame, tone: 'danger' });
      if (!ok) return;
    }
    onNewGame();
  }

  const sans = history.map((h) => displaySan(h.san));
  const turnText = botTurn ? m.thinking : `${m.yourTurn}${chess.inCheck() ? m.check : ''}`;
  /** The last committed move, said by whoever played it: plain SAN for screen readers, figurines on screen. */
  const moveText = (san: string) => (last?.color === game.playerColor[0] ? m.played(san) : m.botPlayed(san));

  // The live line reads the last move and whose turn it is, or the result; a resignation adds no move.
  let announcement: string;
  let feedback: ReactNode = null;
  // Once the game is over, the next steps go in the workspace's actions: the panel footer on
  // desktop, visible on every tab, and right under the verdict on phones.
  let actions: ReactNode;
  if (finished) {
    const v = verdict(finished.result, game.playerColor);
    const verdictText = v === 'win' ? m.won : v === 'loss' ? m.lost : m.draw;
    // The saved reason is in the locale of the moment the game ended; re-derive it for display.
    const reason = finished.resigned
      ? gameMessages[locale].resignation
      : (gameOverReason(chess, locale) ?? finished.reason);
    const result = `${verdictText} — ${reason}`;
    announcement = last && !finished.resigned ? `${moveText(last.san)} ${result}` : result;
    feedback = (
      <FeedbackBox size="lg" tone={VERDICT_TONE[v]} title={<span data-testid="game-verdict">{verdictText}</span>}>
        <p className="tabular-nums">
          {m.gameOver(finished.result)} · {reason}
        </p>
        {!finished.gameId && (
          <p role="alert" className="mt-2 text-sm text-danger-text">
            {m.saveFailed}
          </p>
        )}
      </FeedbackBox>
    );
    actions = (
      <>
        {finished.gameId && (
          <Button variant="primary" onClick={() => navigate(paths.reviewGame(finished.gameId!))}>
            {m.reviewGame}
          </Button>
        )}
        <Button onClick={() => navigate(paths.analysis({ pgn: finished.pgn }))}>{m.openInAnalysis}</Button>
        <Button variant="ghost" onClick={onNewGame}>
          {m.newGame}
        </Button>
      </>
    );
  } else {
    announcement = last ? `${moveText(last.san)} ${turnText}` : turnText;
    // While the engine has failed, the alert in the Game section speaks for the bot's turn.
    // The turn is said here only, once: the title before the first move, the line under the last move after it.
    const turn = engineError ? null : turnText;
    if (last) {
      feedback = (
        <FeedbackBox tone="neutral" title={moveText(displaySan(last.san))} className="tabular-nums">
          {turn && <p data-testid="turn-status">{turn}</p>}
        </FeedbackBox>
      );
    } else if (turn) {
      feedback = (
        <FeedbackBox tone="neutral" title={<span data-testid="turn-status">{turn}</span>} className="tabular-nums" />
      );
    }
  }

  const tip = (
    <p className="text-xs text-fg-muted">
      {m.tipBefore}{' '}
      <Link to={paths.review()} className="text-accent-text hover:underline">
        {m.tipLink}
      </Link>
      .
    </p>
  );

  const gamePanel = finished ? (
    tip
  ) : (
    <div className="flex flex-col gap-3">
      {engineError && (
        <>
          <div>
            <Button size="sm" onClick={() => setEngineFailure('retry')}>
              {m.retry}
            </Button>
          </div>
          <FeedbackBox tone="danger" role="alert" title={engineError.message || m.engineError} />
        </>
      )}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" icon={UndoIcon} onClick={takeback} disabled={!undo} title={m.takebackHint}>
          {m.takeback}
        </Button>
        <Button size="sm" variant="danger" onClick={resign} disabled={game.moves.length < 2}>
          {m.resign}
        </Button>
        <Button size="sm" variant="ghost" onClick={newGame}>
          {m.newGame}
        </Button>
      </div>
      {tip}
    </div>
  );

  const movesPanel =
    sans.length === 0 ? (
      <p className="text-sm text-fg-muted">{playerTurn ? m.firstMove : m.waiting}</p>
    ) : (
      <p className="text-reading leading-relaxed text-fg tabular-nums">{formatSanLine(START_FEN, sans)}</p>
    );

  const sections: WorkspaceSection<MatchSection>[] = [
    { key: 'game', label: m.game, content: gamePanel },
    { key: 'moves', label: m.moves, content: movesPanel },
  ];

  return (
    <div>
      <PageHeader
        title={m.title}
        subtitle={m.matchSubtitle(game.playerColor, level.id, tx(level.name, locale), level.rating)}
      />
      <BoardWorkspace
        board={
          <Board
            fen={fen}
            orientation={game.playerColor}
            onMove={onMove}
            interactive={!finished && playerTurn}
            lastMove={last ? { from: last.from, to: last.to } : null}
          />
        }
        topPlayer={
          <PlayerTag
            name={game.playerColor === 'white' ? names.black : names.white}
            active={!finished && !playerTurn}
            thinking={botTurn && !engineError}
          />
        }
        bottomPlayer={<PlayerTag name={game.playerColor === 'white' ? names.white : names.black} active={!finished && playerTurn} />}
        feedback={feedback}
        announcement={announcement}
        actions={actions}
        panelLabel={m.title}
        sections={sections}
        active={section}
        onChange={setSection}
      />
    </div>
  );
}

function PlayerTag({ name, active, thinking }: { name: string; active: boolean; thinking?: boolean }) {
  const m = useMessages(playMessages);
  return (
    <div className="flex items-center gap-2 text-sm">
      <span aria-hidden="true" className={cn('h-2 w-2 rounded-full', active ? 'bg-accent' : 'bg-line-strong')} />
      <span className={cn('font-medium', active ? 'text-fg' : 'text-fg-muted')}>{name}</span>
      {thinking && <span className="text-xs text-fg-muted">{m.tagThinking}</span>}
    </div>
  );
}

function randomMove(chess: ReturnType<typeof replay>): string | null {
  const moves = chess.moves({ verbose: true });
  if (moves.length === 0) return null;
  const m = moves[Math.floor(Math.random() * moves.length)];
  return `${m.from}${m.to}${m.promotion ?? ''}`;
}
