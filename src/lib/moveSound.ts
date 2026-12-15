import { isSoundEnabled } from './sound.ts';

type Sound = 'move' | 'capture' | 'check' | 'capture-check';
const sounds: Partial<Record<Sound, HTMLAudioElement>> = {};

/** Canonical SAN marks every capture (including en passant) with x and checks with + or #. */
function soundFor(san: string): Sound {
  const capture = san.includes('x');
  if (san.endsWith('+') || san.endsWith('#')) return capture ? 'capture-check' : 'check';
  return capture ? 'capture' : 'move';
}

/** Each clip includes the impact so even a checking capture needs just one playback. */
export function playMoveSound(san: string): void {
  if (!isSoundEnabled() || typeof Audio === 'undefined') return;
  const kind = soundFor(san);
  try {
    const sound = (sounds[kind] ??= new Audio(`${import.meta.env.BASE_URL}sounds/felt/${kind}.wav`));
    sound.currentTime = 0;
    void sound.play().catch(() => undefined); // Autoplay may be blocked before the first gesture.
  } catch {
    // Audio may be unavailable even when the browser exposes the constructor.
  }
}
