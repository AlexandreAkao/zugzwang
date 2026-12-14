import { afterEach, expect, it, vi } from 'vitest';
import { playMoveSound } from './moveSound.ts';

afterEach(() => {
  vi.unstubAllGlobals();
});

it('allows moves when audio is missing or cannot be constructed', () => {
  vi.stubGlobal('Audio', undefined);
  expect(() => playMoveSound('e4')).not.toThrow();
  vi.stubGlobal('Audio', class {
    constructor() { throw new Error('Audio unavailable'); }
  });
  expect(() => playMoveSound('e4')).not.toThrow();
});

it('reuses the local sound and retries from the beginning after autoplay is blocked', () => {
  const play = vi.fn().mockRejectedValueOnce(new DOMException('Blocked', 'NotAllowedError')).mockResolvedValue(undefined);
  const audio = { currentTime: 0, play };
  const Audio = vi.fn(function () { return audio; });
  vi.stubGlobal('Audio', Audio);
  playMoveSound('e4');
  audio.currentTime = 0.1;
  playMoveSound('e5');
  expect(Audio).toHaveBeenCalledExactlyOnceWith('/sounds/felt/move.wav');
  expect(audio.currentTime).toBe(0);
  expect(play).toHaveBeenCalledTimes(2);
});
