import data from './puzzles.json';

/**
 * A Lichess puzzle. `fen` is the position BEFORE the opponent's setup move;
 * `moves[0]` is that setup move, then the user's and opponent's moves alternate.
 */
export interface Puzzle {
  id: string;
  fen: string;
  moves: string[];
  rating: number;
  themes: string[];
}

type RawPuzzle = [string, string, string, number, string];

export const PUZZLES: Puzzle[] = (data.puzzles as RawPuzzle[]).map(([id, fen, moves, rating, themes]) => ({
  id,
  fen,
  moves: moves.split(' '),
  rating,
  themes: themes ? themes.split(' ') : [],
}));

export function lichessPuzzleUrl(id: string): string {
  return `https://lichess.org/training/${id}`;
}
