import type { ParsedGame } from './pgn';
import type { ByColor } from './types';

type ClockState = ByColor<number | null>;

export function readClockSeconds(comment: string): number | undefined {
  const match = /\[%clk\s+(?:(\d+):)?([0-5]?\d):([0-5]\d(?:\.\d+)?)\s*\]/.exec(comment);
  if (!match) return undefined;
  const seconds = Number(match[1] ?? 0) * 3600 + Number(match[2]) * 60 + Number(match[3]);
  return Number.isFinite(seconds) ? seconds : undefined;
}

/** At index 0 both clocks are at the base time. Each ply updates only the mover's clock. */
export function replayClocks(game: ParsedGame, importedClocks?: readonly (number | null)[]): ClockState[] | null {
  const timeControl = /^(?:\d+\/)?(\d+)(?:\+\d+)?$/.exec(game.headers.TimeControl?.trim().split(':')[0] ?? '');
  const base = timeControl && game.startMoveNumber === 1 ? Number(timeControl[1]) : null;
  const initial = base !== null && Number.isSafeInteger(base) ? base : null;
  const startingClocks: ClockState = { white: initial, black: initial };
  const states = [startingClocks];
  let hasClock = initial !== null;
  for (const [i, move] of game.plies.entries()) {
    const recorded = move.clockSeconds ?? importedClocks?.[i];
    const remaining = recorded !== undefined && recorded !== null && Number.isFinite(recorded) && recorded >= 0 ? recorded : null;
    if (remaining !== null) hasClock = true;
    states.push({ ...states[i], [move.color]: remaining });
  }
  return hasClock ? states : null;
}

export function formatClock(seconds: number): string {
  const total = Math.ceil(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor(total / 60) % 60;
  const secs = String(total % 60).padStart(2, '0');
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${secs}` : `${minutes}:${secs}`;
}
