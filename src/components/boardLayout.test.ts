import { describe, expect, it } from 'vitest';
import { boardSide } from './boardLayout.ts';

describe('boardSide', () => {
  it('reserves the page chrome above the board', () => {
    expect(boardSide(false)).toBe('clamp(320px, 100vh - 220px, 640px)');
    expect(boardSide(true)).toBe('clamp(320px, 100vh - 272px, 640px)');
    expect(boardSide(true, 72)).toBe('clamp(320px, 100vh - 344px, 640px)');
  });
});
