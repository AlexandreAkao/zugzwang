import type { Opening } from '../model/types';
import { caroKann } from './caroKann';
import { espanhola } from './espanhola';
import { francesa } from './francesa';
import { gambitoDama } from './gambitoDama';
import { indiaDoRei } from './indiaDoRei';
import { italiana } from './italiana';
import { jogoAberto } from './jogoAberto';
import { londres } from './londres';
import { repertorioE4 } from './repertorioE4';
import { siciliana } from './siciliana';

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
