import { useSyncExternalStore } from 'react';
import { loadJSON, saveJSON } from './storage.ts';

const SOUND_STORAGE_KEY = 'settings:sound';
let enabled = loadJSON<unknown>(SOUND_STORAGE_KEY, true) !== false;
const listeners = new Set<() => void>();

export function isSoundEnabled(): boolean {
  return enabled;
}

export function setSoundEnabled(next: boolean): void {
  saveJSON(SOUND_STORAGE_KEY, next);
  if (enabled === next) return;
  enabled = next;
  for (const listener of listeners) listener();
}

export function subscribeSound(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useSoundEnabled() {
  return useSyncExternalStore(subscribeSound, isSoundEnabled, isSoundEnabled);
}
