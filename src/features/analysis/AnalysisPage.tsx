import { useState } from 'react';
import { Chess } from 'chess.js';
import { Board, type BoardMove } from '../../components/Board.tsx';
import { Button, PageHeader } from '../../components/ui.tsx';

export default function AnalysisPage() {
  const [game, setGame] = useState(() => new Chess());
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [orientation, setOrientation] = useState<'white' | 'black'>('white');

  function onMove(move: BoardMove): boolean {
    const next = new Chess();
    next.loadPgn(game.pgn());
    try {
      const m = next.move(move);
      setGame(next);
      setLastMove({ from: m.from, to: m.to });
      return true;
    } catch {
      return false;
    }
  }

  return (
    <div>
      <PageHeader
        title="Análise"
        actions={
          <>
            <Button size="sm" onClick={() => setOrientation((o) => (o === 'white' ? 'black' : 'white'))}>
              Girar tabuleiro
            </Button>
            <Button size="sm" onClick={() => { setGame(new Chess()); setLastMove(null); }}>
              Reiniciar
            </Button>
          </>
        }
      />
      <div className="max-w-[560px]">
        <Board fen={game.fen()} onMove={onMove} orientation={orientation} lastMove={lastMove} />
      </div>
      <p className="mt-3 font-mono text-sm text-zinc-400">{game.pgn() || 'Posição inicial'}</p>
    </div>
  );
}
