import type { Opening } from '../model/types.ts';
import { caroKann } from './caroKann.ts';
import { espanhola } from './espanhola.ts';
import { francesa } from './francesa.ts';
import { gambitoDama } from './gambitoDama.ts';
import { indiaDoRei } from './indiaDoRei.ts';
import { italiana } from './italiana.ts';
import { jogoAberto } from './jogoAberto.ts';
import { londres } from './londres.ts';
import { repertorioE4 } from './repertorioE4.ts';
import { siciliana } from './siciliana.ts';

/** All courses: aberturas (user plays White) first, then defesas (user plays Black). */
export const OPENINGS: readonly Opening[] = [
  italiana,
  espanhola,
  gambitoDama,
  londres,
  repertorioE4,
  siciliana,
  caroKann,
  francesa,
  jogoAberto,
  indiaDoRei,
];

export function getOpening(id: string): Opening | undefined {
  return OPENINGS.find((o) => o.id === id);
}
