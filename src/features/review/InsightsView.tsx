import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Board } from '../../components/Board.tsx';
import { Card, PageHeader } from '../../components/ui.tsx';
import { listGames } from '../../lib/games.ts';
import { formatScore } from './classify.ts';
import { buildPuzzles, drillStats, loadDrillStates } from './drills.ts';
import { fig, formatDate, percent, plural } from './format.ts';
import { computeInsights, type Insights, type TrendPoint, type WorstPosition } from './insights.ts';
import { CLASS_COLOR, CLASS_LABEL, MOTIF_LABEL, PHASE_HEURISTIC_TEXT, PHASE_LABEL, PIECE_LABEL } from './labels.ts';
import { displayOpening } from './openings.ts';
import { loadIndex } from './store.ts';
import { Bar, LinkButton, StatTile } from './ui.tsx';

export default function InsightsView() {
  const data = useMemo(() => {
    const games = listGames();
    const index = loadIndex();
    const insights = computeInsights(games, index, 12);
    const puzzles = buildPuzzles(games, index);
    const stats = drillStats(puzzles, loadDrillStates());
    return { insights, stats, totalGames: games.length };
  }, []);
  const { insights: ins, stats } = data;

  return (
    <div>
      <PageHeader
        title="Onde estou errando"
        subtitle="Estatísticas dos seus lances (apenas a sua cor) em todas as partidas revisadas com o Stockfish."
        actions={
          stats.due > 0 ? (
            <LinkButton to="/revisao/treinar" variant="primary" className="h-10 px-4">
              Treinar meus erros ({stats.due})
            </LinkButton>
          ) : undefined
        }
      />

      {ins.gamesWithoutColor > 0 && (
        <p className="mb-4 rounded-lg border border-amber-900/50 bg-amber-950/20 p-3 text-sm text-amber-200">
          {ins.gamesWithoutColor} partida{ins.gamesWithoutColor > 1 ? 's revisadas estão' : ' revisada está'} sem a sua cor definida e
          não {ins.gamesWithoutColor > 1 ? 'entram' : 'entra'} nas estatísticas.{' '}
          <Link to="/revisao" className="underline">
            Definir em Minhas partidas
          </Link>
          .
        </p>
      )}

      {ins.games === 0 ? (
        <Card>
          <p className="text-zinc-300">Ainda não há partidas revisadas com a sua cor definida.</p>
          <p className="mt-1 text-sm text-zinc-400">
            Importe partidas (ou jogue contra o Stockfish), abra cada uma em “Minhas partidas” e deixe a análise terminar. Os
            padrões dos seus erros aparecem aqui.
          </p>
          <div className="mt-4 flex gap-2">
            <LinkButton to="/revisao/importar" variant="primary">
              Importar partidas
            </LinkButton>
            <LinkButton to="/revisao" variant="secondary">
              Minhas partidas
            </LinkButton>
          </div>
        </Card>
      ) : (
        <InsightsBody ins={ins} />
      )}
    </div>
  );
}

function InsightsBody({ ins }: { ins: Insights }) {
  const maxPhase = Math.max(...ins.byPhase.map((p) => p.seriousPer100 ?? 0), 0.01);
  const maxPiece = Math.max(...ins.byPiece.map((p) => p.blunders + p.mistakes + p.inaccuracies), 1);
  const maxMotif = Math.max(...ins.motifs.map((m) => m.count), 1);
  return (
    <div className="flex flex-col gap-5">
      {ins.topWeakness && (
        <div className="rounded-xl border border-red-900/50 bg-red-950/20 p-4">
          <div className="text-xs uppercase tracking-wide text-red-300">Seu principal ponto fraco</div>
          <div className="mt-1 text-xl font-semibold text-zinc-100">{ins.topWeakness}</div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <StatTile label="Partidas revisadas" value={ins.games} />
        <StatTile label="Precisão média" value={percent(ins.avgAccuracy)} />
        <StatTile label="Blunders/partida" value={ins.blundersPerGame === null ? '—' : ins.blundersPerGame.toFixed(1)} tone={ins.blundersPerGame && ins.blundersPerGame >= 1 ? 'bad' : undefined} />
        <StatTile label="Erros/partida" value={ins.mistakesPerGame === null ? '—' : ins.mistakesPerGame.toFixed(1)} />
        <StatTile label="Imprecisões" value={ins.counts.inaccuracy} hint={`em ${ins.moves} lances seus`} />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Erros por fase da partida">
          <ul className="flex flex-col gap-3">
            {ins.byPhase.map((p) => (
              <li key={p.phase}>
                <div className="mb-1 flex justify-between text-sm">
                  <span className="font-medium text-zinc-200">{PHASE_LABEL[p.phase]}</span>
                  <span className="text-zinc-400">
                    {p.seriousPer100 === null ? 'sem lances' : `${p.seriousPer100.toFixed(1)} erros graves / 100 lances`}
                  </span>
                </div>
                <Bar value={p.seriousPer100 ?? 0} max={maxPhase} />
                <div className="mt-1 text-xs text-zinc-500">
                  <span style={{ color: CLASS_COLOR.blunder }}>{plural(p.blunders, 'blunder', 'blunders')}</span> ·{' '}
                  <span style={{ color: CLASS_COLOR.mistake }}>{plural(p.mistakes, 'erro', 'erros')}</span> ·{' '}
                  <span style={{ color: CLASS_COLOR.inaccuracy }}>{plural(p.inaccuracies, 'imprecisão', 'imprecisões')}</span> ·{' '}
                  {plural(p.moves, 'lance', 'lances')}
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-zinc-500" title={PHASE_HEURISTIC_TEXT}>
            Como as fases são definidas: {PHASE_HEURISTIC_TEXT}
          </p>
        </Card>

        <Card title="Padrões recorrentes">
          {ins.motifs.length === 0 ? (
            <p className="text-sm text-zinc-400">Nenhum padrão detectado ainda.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {ins.motifs.map((m) => (
                <li key={m.motif}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span className="text-zinc-200">{MOTIF_LABEL[m.motif]}</span>
                    <span className="text-zinc-400">
                      {m.count}× em {m.games} partida{m.games > 1 ? 's' : ''}
                    </span>
                  </div>
                  <Bar value={m.count} max={maxMotif} color="#f97316" />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Por abertura">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase text-zinc-500">
                <tr>
                  <th className="pb-2 font-medium">Abertura</th>
                  <th className="pb-2 text-right font-medium">Partidas</th>
                  <th className="pb-2 text-right font-medium">V/E/D</th>
                  <th className="pb-2 text-right font-medium">Precisão</th>
                  <th className="pb-2 text-right font-medium" title="Erros + blunders por partida">
                    Erros graves/part.
                  </th>
                </tr>
              </thead>
              <tbody>
                {ins.byOpening.map((o) => (
                  <tr key={o.name} className="border-t border-zinc-800/70">
                    <td className="py-1.5 pr-2 text-zinc-200">{o.name}</td>
                    <td className="py-1.5 text-right tabular-nums">{o.games}</td>
                    <td className="py-1.5 text-right tabular-nums text-zinc-400">
                      {o.wins}/{o.draws}/{o.losses}
                    </td>
                    <td className="py-1.5 text-right tabular-nums">{percent(o.avgAccuracy, 0)}</td>
                    <td className="py-1.5 text-right tabular-nums" style={{ color: o.seriousPerGame >= 1 ? CLASS_COLOR.blunder : undefined }}>
                      {o.seriousPerGame.toFixed(1)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card title="Por peça movida">
          {ins.byPiece.length === 0 ? (
            <p className="text-sm text-zinc-400">Sem erros registrados.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {ins.byPiece.map((p) => (
                <li key={p.piece}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span className="text-zinc-200">{PIECE_LABEL[p.piece]}</span>
                    <span className="text-xs text-zinc-400">
                      {plural(p.blunders, 'blunder', 'blunders')} · {plural(p.mistakes, 'erro', 'erros')} ·{' '}
                      {plural(p.inaccuracies, 'imprecisão', 'imprecisões')}
                    </span>
                  </div>
                  <Bar value={p.blunders + p.mistakes + p.inaccuracies} max={maxPiece} color="#a855f7" />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card title="Evolução da precisão">
        <TrendChart points={ins.trend} />
      </Card>

      <Card title="Piores posições — onde você mais perdeu">
        {ins.worst.length === 0 ? (
          <p className="text-sm text-zinc-400">Nenhum erro grave. Continue assim!</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {ins.worst.map((w) => (
              <WorstCard key={`${w.gameId}:${w.ply}`} w={w} />
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

function WorstCard({ w }: { w: WorstPosition }) {
  const arrows = [{ from: w.uci.slice(0, 2), to: w.uci.slice(2, 4), color: CLASS_COLOR[w.classification] }];
  if (w.bestMove && w.bestMove !== w.uci) arrows.push({ from: w.bestMove.slice(0, 2), to: w.bestMove.slice(2, 4), color: 'rgba(34,197,94,0.85)' });
  const moveLabel = `${w.moveNumber}${w.color === 'white' ? '.' : '...'} ${fig(w.san)}`;
  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-950/40 p-3">
      <div className="mx-auto w-full max-w-[240px]">
        <Board fen={w.fenBefore} orientation={w.color} arrows={arrows} interactive={false} />
      </div>
      <div className="mt-2 text-sm">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold">
            Você jogou <span style={{ color: CLASS_COLOR[w.classification] }}>{moveLabel}</span>
          </span>
          <span className="rounded px-1.5 py-0.5 text-xs font-semibold text-zinc-950" style={{ backgroundColor: CLASS_COLOR[w.classification] }}>
            {CLASS_LABEL[w.classification]}
          </span>
        </div>
        <div className="mt-1 text-zinc-300">
          Melhor: <span className="font-mono text-emerald-300">{w.bestSan ? fig(w.bestSan) : '—'}</span>
          <span className="ml-2 text-xs text-zinc-500">
            {formatScore(w.evalBefore)} → {formatScore(w.evalAfter)} · −{w.winLoss.toFixed(0)}%
          </span>
        </div>
        {w.explanation[0] && <p className="mt-1 text-xs text-zinc-400">{fig(w.explanation[0])}</p>}
        <p className="mt-1 truncate text-xs text-zinc-500" title={displayOpening(w.opening)}>
          vs {w.opponent} · {PHASE_LABEL[w.phase]} · {displayOpening(w.opening)}
          {w.playedAt ? ` · ${formatDate(w.playedAt)}` : ''}
        </p>
        <div className="mt-2 flex flex-wrap gap-1">
          <LinkButton to={`/revisao/partida/${w.gameId}?lance=${w.ply}`} variant="secondary">
            Ver na partida
          </LinkButton>
          <LinkButton to={`/analise?fen=${encodeURIComponent(w.fenBefore)}`}>Analisar ↗</LinkButton>
        </div>
      </div>
    </div>
  );
}

function TrendChart({ points }: { points: TrendPoint[] }) {
  if (points.length < 2) {
    return <p className="text-sm text-zinc-400">Revise pelo menos duas partidas para ver a evolução.</p>;
  }
  const W = 1000;
  const H = 200;
  const pad = 28;
  const min = Math.max(0, Math.floor(Math.min(...points.map((p) => p.accuracy)) / 10) * 10 - 10);
  const max = 100;
  const x = (i: number) => pad + (i / (points.length - 1)) * (W - pad * 2);
  const y = (v: number) => H - pad - ((v - min) / (max - min)) * (H - pad * 2);
  const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.accuracy).toFixed(1)}`).join(' ');
  // Moving average over the last 5 games.
  const avg = points.map((_, i) => {
    const slice = points.slice(Math.max(0, i - 4), i + 1);
    return slice.reduce((s, p) => s + p.accuracy, 0) / slice.length;
  });
  const avgPath = avg.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const color = (r: TrendPoint['result']) => (r === 'win' ? '#22c55e' : r === 'loss' ? '#ef4444' : '#a1a1aa');
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto max-h-64 w-full" role="img" aria-label="Precisão por partida ao longo do tempo">
        {[min, (min + max) / 2, max].map((v) => (
          <g key={v}>
            <line x1={pad} x2={W - pad} y1={y(v)} y2={y(v)} stroke="#27272a" />
            <text x={2} y={y(v) + 4} fontSize={13} fill="#71717a">
              {Math.round(v)}%
            </text>
          </g>
        ))}
        <path d={path} fill="none" stroke="#52525b" strokeWidth={1.5} />
        <path d={avgPath} fill="none" stroke="#10b981" strokeWidth={2.5} />
        {points.map((p, i) => (
          <Link key={p.gameId} to={`/revisao/partida/${p.gameId}`}>
            <circle cx={x(i)} cy={y(p.accuracy)} r={6} fill={color(p.result)}>
              <title>{`${formatDate(p.date)} vs ${p.opponent}: ${p.accuracy.toFixed(1)}%`}</title>
            </circle>
          </Link>
        ))}
      </svg>
      <p className="mt-1 text-xs text-zinc-500">
        Cada ponto é uma partida (verde = vitória, vermelho = derrota, cinza = empate). Linha verde: média das últimas 5.
      </p>
    </div>
  );
}
