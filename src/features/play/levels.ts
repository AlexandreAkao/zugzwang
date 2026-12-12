import type { PlayOptions } from '../../engine/types.ts';

export interface BotLevel {
  id: number;
  name: string;
  /** Approximate rating shown to the user. */
  rating: string;
  options: PlayOptions;
  /** Probability (0..1) of playing a random legal move instead of the engine move (makes low levels beatable). */
  randomness: number;
}

export const BOT_LEVELS: BotLevel[] = [
  { id: 1, name: 'Iniciante', rating: '~600', options: { skillLevel: 0, movetimeMs: 50 }, randomness: 0.45 },
  { id: 2, name: 'Novato', rating: '~900', options: { skillLevel: 0, movetimeMs: 100 }, randomness: 0.25 },
  { id: 3, name: 'Casual', rating: '~1150', options: { skillLevel: 2, movetimeMs: 150 }, randomness: 0.1 },
  { id: 4, name: 'Intermediário', rating: '~1400', options: { elo: 1400, movetimeMs: 300 }, randomness: 0 },
  { id: 5, name: 'Clube', rating: '~1700', options: { elo: 1700, movetimeMs: 400 }, randomness: 0 },
  { id: 6, name: 'Avançado', rating: '~2000', options: { elo: 2000, movetimeMs: 500 }, randomness: 0 },
  { id: 7, name: 'Especialista', rating: '~2400', options: { elo: 2400, movetimeMs: 700 }, randomness: 0 },
  { id: 8, name: 'Máximo', rating: '3000+', options: { skillLevel: 20, movetimeMs: 1000 }, randomness: 0 },
];

export function getLevel(id: number): BotLevel {
  return BOT_LEVELS.find((l) => l.id === id) ?? BOT_LEVELS[2];
}
