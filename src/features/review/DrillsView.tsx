import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Chess } from 'chess.js';
import { Board, type BoardArrow, type BoardMove } from '../../components/Board.tsx';
import { Button, Card, PageHeader, Spinner } from '../../components/ui.tsx';
import { getEngine } from '../../engine/index.ts';
import { listGames } from '../../lib/games.ts';
import { formatScore } from './classify.ts';
import {
  BOX_INTERVAL_DAYS,
  buildPuzzles,
  checkDrillMove,
  drillStats,
  duePuzzles,
  loadDrillStates,
  recheckDrillMove,
  recordDrillResult,
  type Puzzle,
} from './drills.ts';
import { colorLabel, formatDate } from './format.ts';
import { CLASS_COLOR, CLASS_LABEL, MOTIF_LABEL, PHASE_LABEL } from './labels.ts';
import { displayOpening } from './openings.ts';
import { formatSanLine } from './pgn.ts';
import { loadIndex } from './store.ts';
import { LinkButton, StatTile } from './ui.tsx';

type Mode = 'solving' | 'checking' | 'correct' | 'wrong' | 'revealed';

const BEST_ARROW = 'rgba(34, 197, 94, 0.85)';

export default function DrillsView() {
  const puzzles = useMemo(() => buildPuzzles(listGames(), loadIndex()), []);
  const [states, setStates] = useState(() => loadDrillStates());
  // Session queue is fixed at start; finished items leave it, so failed ones don't loop forever.
  const [queue, setQueue] = useState<Puzzle[]>(() => duePuzzles(puzzles, loadDrillStates()));
  const [solved, setSolved] = useState(0);
  const stats = drillStats(puzzles, states);
  const current = queue[0];

  function finish(p: Puzzle) {
    setQueue((q) => q.filter((x) => x.id !== p.id));
  }

  function record(p: Puzzle, correct: boolean) {
    recordDrillResult(p.id, correct);
    setStates(loadDrillStates());
    if (correct) setSolved((n) => n + 1);
  }

  const [openedAt] = useState(() => Date.now());
  const futureDue = Object.values(states)
    .map((s) => Date.parse(s.due))
    .filter((t) => t > openedAt);
  const nextDue = futureDue.length ? new Date(Math.min(...futureDue)) : null;

  return (
    <div>
      <PageHeader
        title="Treinar meus erros"
        subtitle="Exercícios criados a partir dos seus erros e blunders: encontre o lance que você não viu na partida."
      />
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Para hoje" value={queue.length} tone={queue.length > 0 ? 'bad' : 'good'} />
        <StatTile label="Resolvidos agora" value={solved} />
        <StatTile label="Dominados" value={`${stats.mastered}/${stats.total}`} hint="acertados várias vezes seguidas" />
        <StatTile label="Novos" value={stats.fresh} hint="ainda não tentados" />
      </div>

      {puzzles.length === 0 ? (
        <Card>
          <p className="text-zinc-300">Ainda não há exercícios.</p>
          <p className="mt-1 text-sm text-zinc-400">
            Cada Erro ou Blunder seu em uma partida revisada vira um exercício aqui. Revise partidas (com a sua cor definida) para
            começar.
          </p>
          <div className="mt-4 flex gap-2">
            <LinkButton to="/revisao" variant="primary">
              Minhas partidas
            </LinkButton>
            <LinkButton to="/revisao/importar" variant="secondary">
              Importar partidas
            </LinkButton>
          </div>
        </Card>
      ) : !current ? (
        <Card>
          <p className="text-lg font-semibold text-emerald-300">Tudo em dia! 🎉</p>
          <p className="mt-1 text-sm text-zinc-400">
            Você não tem exercícios pendentes.
            {nextDue && ` Próxima revisão: ${formatDate(nextDue.toISOString())}.`} Os exercícios voltam em intervalos crescentes
            ({BOX_INTERVAL_DAYS.slice(1).join(', ')} dias) conforme você acerta.
          </p>
        </Card>
      ) : (
        <PuzzleCard key={current.id} puzzle={current} onRecord={record} onNext={finish} remaining={queue.length} />
      )}
    </div>
  );
}

function PuzzleCard({
  puzzle,
  onRecord,
  onNext,
  remaining,
}: {
  puzzle: Puzzle;
  onRecord: (p: Puzzle, correct: boolean) => void;
  onNext: (p: Puzzle) => void;
  remaining: number;
}) {
  const [fen, setFen] = useState(puzzle.fen);
  const [mode, setMode] = useState<Mode>('solving');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [tried, setTried] = useState<{ from: string; to: string } | null>(null);
  const [hint, setHint] = useState(false);
  const recorded = useRef(false);
  const ctrl = useRef<AbortController | null>(null);
  useEffect(() => () => ctrl.current?.abort(), []);

  function recordOnce(correct: boolean) {
    if (recorded.current) return;
    recorded.current = true;
    onRecord(puzzle, correct);
  }

  function onMove(m: BoardMove): boolean {
    if (mode !== 'solving' && mode !== 'wrong') return false;
    const chess = new Chess(puzzle.fen);
    let after: string;
    let uci: string;
    let san: string;
    try {
      const mv = chess.move({ from: m.from, to: m.to, promotion: m.promotion });
      after = mv.after;
      uci = mv.lan;
      san = mv.san;
    } catch {
      return false;
    }
    setFen(after);
    setTried({ from: m.from, to: m.to });
    const verdict = checkDrillMove(puzzle, uci);
    if (verdict === 'best' || verdict === 'good') {
      setMode('correct');
      setFeedback(verdict === 'best' ? `Correto! ${san} é o melhor lance.` : `Correto! ${san} é tão bom quanto o melhor lance (${puzzle.bestSan}).`);
      recordOnce(true);
      return true;
    }
    if (verdict === 'played') {
      setMode('wrong');
      setFeedback(`${san} foi o lance da partida — justamente o erro. Tente outro.`);
      recordOnce(false);
      return true;
    }
    setMode('checking');
    setFeedback('Verificando com o Stockfish…');
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    recheckDrillMove(puzzle, after, getEngine(), { depth: 14, signal: c.signal })
      .then((r) => {
        if (c.signal.aborted) return;
        if (r.accepted) {
          setMode('correct');
          setFeedback(`Também serve! O Stockfish avalia ${san} praticamente igual ao melhor lance (${puzzle.bestSan}).`);
          recordOnce(true);
        } else {
          setMode('wrong');
          setFeedback(`${san} não é o melhor (perde ${r.winLoss.toFixed(0)}% de chance de vitória). Tente de novo.`);
          recordOnce(false);
        }
      })
      .catch((e: unknown) => {
        if (c.signal.aborted || (e instanceof Error && e.name === 'AbortError')) return;
        setMode('wrong');
        setFeedback(`${san} não é o lance esperado. Tente de novo.`);
        recordOnce(false);
      });
    return true;
  }

  function retry() {
    setFen(puzzle.fen);
    setTried(null);
    setMode('wrong');
    setFeedback('Tente outro lance.');
  }

  function reveal() {
    ctrl.current?.abort();
    recordOnce(false);
    setFen(puzzle.fen);
    setTried(null);
    setMode('revealed');
    setFeedback(null);
  }

  const solvedOrRevealed = mode === 'correct' || mode === 'revealed';
  const arrows: BoardArrow[] = [];
  if (mode === 'revealed') arrows.push({ from: puzzle.bestMove.slice(0, 2), to: puzzle.bestMove.slice(2, 4), color: BEST_ARROW });
  const squareStyles: Record<string, CSSProperties> = {};
  if (hint && !solvedOrRevealed) squareStyles[puzzle.bestMove.slice(0, 2)] = { boxShadow: 'inset 0 0 0 4px rgba(250, 204, 21, 0.9)' };
  const showWrongBoard = mode === 'wrong' && fen !== puzzle.fen;
  const moveLabel = `${puzzle.moveNumber}${puzzle.color === 'white' ? '.' : '...'}`;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,520px)_minmax(0,1fr)]">
      <div className="min-w-0">
        <Board
          fen={fen}
          orientation={puzzle.color}
          onMove={onMove}
          interactive={mode === 'solving' || (mode === 'wrong' && !showWrongBoard)}
          arrows={arrows}
          lastMove={tried}
          squareStyles={squareStyles}
        />
        <p className="mt-2 text-xs text-zinc-500">Faltam {remaining} exercício{remaining > 1 ? 's' : ''} nesta sessão.</p>
      </div>
      <div className="flex min-w-0 flex-col gap-4">
        <Card title="Encontre o melhor lance">
          <p className="text-lg font-semibold">
            {colorLabel(puzzle.color)} jogam — lance {moveLabel}
          </p>
          <p className="mt-1 text-sm text-zinc-400">
            Partida contra {puzzle.opponent} · {PHASE_LABEL[puzzle.phase]} · {displayOpening(puzzle.opening)}
          </p>
          <p className="mt-1 text-sm text-zinc-400">
            Avaliação antes do seu erro: <span className="text-zinc-200">{formatScore(puzzle.evalBefore)}</span>
          </p>

          {feedback && (
            <div
              className={
                mode === 'correct'
                  ? 'mt-3 rounded-lg border border-emerald-800 bg-emerald-950/40 p-3 text-sm text-emerald-200'
                  : mode === 'checking'
                    ? 'mt-3 flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 p-3 text-sm text-zinc-300'
                    : 'mt-3 rounded-lg border border-red-900 bg-red-950/30 p-3 text-sm text-red-200'
              }
              role="status"
            >
              {mode === 'checking' && <Spinner className="h-4 w-4" />}
              {feedback}
            </div>
          )}

          {solvedOrRevealed && (
            <div className="mt-3 space-y-2 text-sm">
              <p>
                <span className="text-zinc-400">Solução: </span>
                <span className="font-mono text-emerald-300">{formatSanLine(puzzle.fen, puzzle.solutionSan.length ? puzzle.solutionSan : [puzzle.bestSan ?? ''])}</span>
              </p>
              <p>
                <span className="text-zinc-400">Na partida você jogou </span>
                <span className="font-mono" style={{ color: CLASS_COLOR[puzzle.classification] }}>
                  {puzzle.playedSan}
                </span>{' '}
                <span className="text-zinc-400">
                  ({CLASS_LABEL[puzzle.classification]}, −{puzzle.winLoss.toFixed(0)}% de chance de vitória)
                </span>
              </p>
              {puzzle.motifs.length > 0 && (
                <p className="flex flex-wrap gap-1">
                  {puzzle.motifs.map((m) => (
                    <span key={m} className="rounded bg-zinc-800 px-2 py-0.5 text-xs text-zinc-300">
                      {MOTIF_LABEL[m]}
                    </span>
                  ))}
                </p>
              )}
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            {mode === 'solving' && (
              <Button size="sm" onClick={() => setHint(true)} disabled={hint}>
                💡 Dica
              </Button>
            )}
            {showWrongBoard && (
              <Button size="sm" variant="primary" onClick={retry}>
                Tentar de novo
              </Button>
            )}
            {!solvedOrRevealed && (
              <Button size="sm" variant="ghost" onClick={reveal} disabled={mode === 'checking'}>
                Ver solução
              </Button>
            )}
            {solvedOrRevealed && (
              <Button size="sm" variant="primary" onClick={() => onNext(puzzle)}>
                Próximo →
              </Button>
            )}
            {!solvedOrRevealed && (
              <Button size="sm" variant="ghost" onClick={() => onNext(puzzle)} disabled={mode === 'checking'}>
                Pular
              </Button>
            )}
          </div>
          <div className="mt-3 flex flex-wrap gap-1 border-t border-zinc-800 pt-3">
            <LinkButton to={`/revisao/partida/${puzzle.gameId}?lance=${puzzle.ply}`}>Ver na partida</LinkButton>
            <LinkButton to={`/analise?fen=${encodeURIComponent(puzzle.fen)}`}>Analisar no tabuleiro ↗</LinkButton>
          </div>
        </Card>
      </div>
    </div>
  );
}
