import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Chess } from 'chess.js';
import { Board, type BoardArrow, type BoardMove } from '../../components/Board.tsx';
import { EvalBar } from '../../components/EvalBar.tsx';
import { Button, Card, PageHeader, Spinner } from '../../components/ui.tsx';
import { formatScore, getEngine, type AnalysisResult } from '../../engine/index.ts';
import { cn } from '../../lib/cn.ts';
import { displaySan, formatSanLine, gameOverReason, pvToSan, uciToMove } from '../../lib/chess.ts';
import { currentFen, goTo, linePgn, newLine, parseInput, playMove, type MoveLine } from './line.ts';

const ANALYSIS_DEPTH = 22;
const MULTI_PV = 3;
const BOARD_MAX_WIDTH = 'min(100%, 640px, calc(100vh - 15rem))';
const LINE_COLORS = ['rgba(16, 185, 129, 0.85)', 'rgba(56, 189, 248, 0.7)', 'rgba(250, 204, 21, 0.6)'];

function initialLine(params: URLSearchParams): { line: MoveLine; error: string | null } {
  const raw = params.get('pgn') ?? params.get('fen');
  if (!raw) return { line: newLine(), error: null };
  const parsed = parseInput(raw);
  return parsed ? { line: parsed, error: null } : { line: newLine(), error: 'Não foi possível ler a posição/partida da URL.' };
}

export default function AnalysisPage() {
  const [params] = useSearchParams();
  const key = `${params.get('fen') ?? ''}|${params.get('pgn') ?? ''}`;
  // Remount when the URL position changes so state re-initializes from it.
  return <AnalysisBoard key={key} params={params} />;
}

function AnalysisBoard({ params }: { params: URLSearchParams }) {
  const [init] = useState(() => initialLine(params));
  const [line, setLine] = useState<MoveLine>(init.line);
  const [orientation, setOrientation] = useState<'white' | 'black'>(() =>
    init.line.startFen.split(' ')[1] === 'b' && init.line.plies.length === 0 ? 'black' : 'white',
  );
  const [engineOn, setEngineOn] = useState(true);
  const [showArrows, setShowArrows] = useState(true);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [message, setMessage] = useState<{ text: string; tone: 'error' | 'ok' } | null>(
    init.error ? { text: init.error, tone: 'error' } : null,
  );

  const fen = currentFen(line);
  const gameOver = useMemo(() => {
    try {
      return gameOverReason(new Chess(fen));
    } catch {
      return null;
    }
  }, [fen]);

  // Live engine analysis of the current position.
  useEffect(() => {
    if (!engineOn) return;
    const ctrl = new AbortController();
    const engine = getEngine();
    engine
      .analyze(fen, { depth: ANALYSIS_DEPTH, multiPv: MULTI_PV, signal: ctrl.signal, onUpdate: setAnalysis })
      .then((res) => {
        setAnalysis(res);
        setEngineError(null);
      })
      .catch((err: Error) => {
        if (err.name !== 'AbortError') setEngineError(err.message || 'Erro no motor');
      });
    return () => ctrl.abort();
  }, [fen, engineOn]);

  // Keyboard navigation.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      if (e.key === 'ArrowLeft') setLine((l) => goTo(l, l.index - 1));
      else if (e.key === 'ArrowRight') setLine((l) => goTo(l, l.index + 1));
      else if (e.key === 'Home') setLine((l) => goTo(l, 0));
      else if (e.key === 'End') setLine((l) => goTo(l, l.plies.length));
      else if (e.key === 'f') setOrientation((o) => (o === 'white' ? 'black' : 'white'));
      else return;
      e.preventDefault();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const current = engineOn && analysis && analysis.fen === fen ? analysis : null;
  const topScore = current?.lines[0]?.score ?? null;

  const arrows = useMemo<BoardArrow[]>(() => {
    if (!current || !showArrows) return [];
    return current.lines
      .filter((l) => l.pv.length > 0)
      .map((l, i) => {
        const m = uciToMove(l.pv[0]);
        return { from: m.from, to: m.to, color: LINE_COLORS[i] ?? LINE_COLORS[2] };
      })
      .reverse(); // draw the best line last (on top)
  }, [current, showArrows]);

  const lastPly = line.index > 0 ? line.plies[line.index - 1] : null;

  function onMove(move: BoardMove): boolean {
    const next = playMove(line, move);
    if (!next) return false;
    setLine(next);
    return true;
  }

  function playUci(uci: string) {
    const next = playMove(line, uci);
    if (next) setLine(next);
  }

  function loadInput() {
    const parsed = parseInput(input);
    if (!parsed) {
      setMessage({ text: 'FEN ou PGN inválido.', tone: 'error' });
      return;
    }
    setLine(parsed);
    setInput('');
    setMessage({ text: parsed.plies.length ? `Partida carregada (${parsed.plies.length} lances).` : 'Posição carregada.', tone: 'ok' });
  }

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setMessage({ text: `${label} copiado.`, tone: 'ok' });
    } catch {
      setMessage({ text: `Não foi possível copiar o ${label}.`, tone: 'error' });
    }
  }

  return (
    <div>
      <PageHeader
        title="Análise"
        subtitle="Explore posições com o Stockfish. Use ← e → para navegar pelos lances."
        actions={
          <>
            <Button size="sm" onClick={() => setOrientation((o) => (o === 'white' ? 'black' : 'white'))} title="Atalho: F">
              ⇅ Girar tabuleiro
            </Button>
            <Button size="sm" onClick={() => setLine(newLine())}>
              Nova análise
            </Button>
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="w-full" style={{ maxWidth: BOARD_MAX_WIDTH }}>
          <div className="flex gap-2">
            {engineOn && <EvalBar score={topScore} orientation={orientation} className="self-stretch" />}
            <div className="min-w-0 flex-1">
              <Board fen={fen} orientation={orientation} onMove={onMove} arrows={arrows} lastMove={lastPly} />
            </div>
          </div>
          <div>
            <div className="mt-3 flex items-center justify-center gap-2">
              <NavButton label="Início" onClick={() => setLine((l) => goTo(l, 0))} disabled={line.index === 0}>⏮</NavButton>
              <NavButton label="Lance anterior (←)" onClick={() => setLine((l) => goTo(l, l.index - 1))} disabled={line.index === 0}>◀</NavButton>
              <NavButton label="Próximo lance (→)" onClick={() => setLine((l) => goTo(l, l.index + 1))} disabled={line.index >= line.plies.length}>▶</NavButton>
              <NavButton label="Fim" onClick={() => setLine((l) => goTo(l, l.plies.length))} disabled={line.index >= line.plies.length}>⏭</NavButton>
            </div>
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <Card
            title="Motor"
            actions={
              <div className="flex items-center gap-3 text-xs text-zinc-400">
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input type="checkbox" checked={showArrows} onChange={(e) => setShowArrows(e.target.checked)} className="accent-emerald-500" />
                  Setas
                </label>
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input type="checkbox" checked={engineOn} onChange={(e) => setEngineOn(e.target.checked)} className="accent-emerald-500" />
                  Stockfish
                </label>
              </div>
            }
          >
            {!engineOn ? (
              <p className="text-sm text-zinc-500">Análise desligada.</p>
            ) : engineError ? (
              <p className="text-sm text-red-400">{engineError}</p>
            ) : gameOver ? (
              <p className="text-sm text-zinc-300">
                {gameOver}
                {gameOver === 'Xeque-mate' && (fen.split(' ')[1] === 'w' ? ' — as pretas venceram.' : ' — as brancas venceram.')}
              </p>
            ) : !current || current.lines.length === 0 ? (
              <div className="flex items-center gap-2 text-sm text-zinc-400">
                <Spinner className="h-4 w-4" /> Calculando…
              </div>
            ) : (
              <div>
                <div className="mb-2 flex items-baseline justify-between text-xs text-zinc-500">
                  <span>Stockfish 19 · lite</span>
                  <span data-testid="engine-depth">profundidade {current.depth}</span>
                </div>
                <ul className="space-y-1.5">
                  {current.lines.map((l, i) => {
                    const sans = pvToSan(fen, l.pv, 12).map((san) => displaySan(san));
                    return (
                      <li key={l.multipv}>
                        <button
                          type="button"
                          onClick={() => l.pv[0] && playUci(l.pv[0])}
                          className="flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left hover:bg-zinc-800"
                          title="Jogar o primeiro lance desta linha"
                        >
                          <span
                            className={cn(
                              'mt-0.5 min-w-14 rounded px-1.5 py-0.5 text-center font-mono text-xs font-semibold',
                              l.score.type === 'mate' || Math.abs(l.score.value) >= 50
                                ? l.score.value >= 0
                                  ? 'bg-zinc-100 text-zinc-900'
                                  : 'bg-zinc-950 text-zinc-100 ring-1 ring-zinc-700'
                                : 'bg-zinc-700 text-zinc-100',
                            )}
                            style={{ borderLeft: `3px solid ${LINE_COLORS[i] ?? LINE_COLORS[2]}` }}
                          >
                            {formatScore(l.score)}
                          </span>
                          <span className="min-w-0 flex-1 truncate font-mono text-sm text-zinc-300" title={formatSanLine(fen, sans)}>
                            {formatSanLine(fen, sans)}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </Card>

          <Card title="Lances">
            <MoveList line={line} onSelect={(i) => setLine((l) => goTo(l, i))} />
          </Card>

          <Card title="Carregar posição ou partida">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Cole um FEN ou PGN…"
              rows={3}
              className="w-full resize-y rounded-lg border border-zinc-800 bg-zinc-950 p-2 font-mono text-xs text-zinc-200 placeholder:text-zinc-600 focus:border-accent-500 focus:outline-none"
            />
            <div className="mt-2 flex flex-wrap gap-2">
              <Button size="sm" variant="primary" onClick={loadInput} disabled={!input.trim()}>
                Carregar
              </Button>
              <Button size="sm" variant="ghost" onClick={() => copy(fen, 'FEN')}>
                Copiar FEN
              </Button>
              <Button size="sm" variant="ghost" onClick={() => copy(linePgn(line), 'PGN')} disabled={line.plies.length === 0}>
                Copiar PGN
              </Button>
            </div>
            {message && (
              <p className={cn('mt-2 text-xs', message.tone === 'error' ? 'text-red-400' : 'text-accent-400')}>{message.text}</p>
            )}
            <p className="mt-2 break-all font-mono text-[11px] text-zinc-600">{fen}</p>
          </Card>
        </div>
      </div>
    </div>
  );
}

function NavButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <Button size="sm" variant="secondary" onClick={onClick} disabled={disabled} aria-label={label} title={label} className="w-12">
      {children}
    </Button>
  );
}

function MoveList({ line, onSelect }: { line: MoveLine; onSelect: (index: number) => void }) {
  if (line.plies.length === 0) return <p className="text-sm text-zinc-500">Faça um lance no tabuleiro.</p>;
  const fenParts = line.startFen.split(' ');
  const blackFirst = fenParts[1] === 'b';
  const firstNo = Number(fenParts[5]) || 1;
  const rows: Array<{ no: number; white: number | null; black: number | null }> = [];
  line.plies.forEach((_, i) => {
    const ply = i + (blackFirst ? 1 : 0);
    const no = firstNo + Math.floor(ply / 2);
    if (ply % 2 === 0) rows.push({ no, white: i, black: null });
    else if (rows.length && rows[rows.length - 1].no === no) rows[rows.length - 1].black = i;
    else rows.push({ no, white: null, black: i });
  });

  const cell = (i: number | null) =>
    i === null ? (
      <span className="px-2 text-zinc-600">…</span>
    ) : (
      <button
        type="button"
        onClick={() => onSelect(i + 1)}
        className={cn(
          'rounded px-2 py-0.5 text-left font-mono text-sm',
          line.index === i + 1 ? 'bg-accent-500/20 text-accent-300' : 'text-zinc-200 hover:bg-zinc-800',
        )}
      >
        {displaySan(line.plies[i].san)}
      </button>
    );

  return (
    <div className="max-h-64 overflow-y-auto">
      <ol className="grid grid-cols-[2.5rem_1fr_1fr] gap-y-0.5">
        {rows.map((r) => (
          <li key={r.no} className="contents">
            <span className="py-0.5 text-right font-mono text-sm text-zinc-500">{r.no}.</span>
            {cell(r.white)}
            {cell(r.black)}
          </li>
        ))}
      </ol>
    </div>
  );
}
