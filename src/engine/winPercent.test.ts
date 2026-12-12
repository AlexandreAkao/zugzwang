import { describe, expect, it } from 'vitest';
import { winPercent } from './winPercent.ts';

describe('winPercent', () => {
  it('is 50 at equality and symmetric', () => {
    expect(winPercent({ type: 'cp', value: 0 })).toBe(50);
    const up = winPercent({ type: 'cp', value: 150 });
    const down = winPercent({ type: 'cp', value: -150 });
    expect(up + down).toBeCloseTo(100, 6);
    expect(up).toBeGreaterThan(60);
  });

  it('maps mate scores to 0/100', () => {
    expect(winPercent({ type: 'mate', value: 3 })).toBe(100);
    expect(winPercent({ type: 'mate', value: -2 })).toBe(0);
  });

  it('matches the lichess formula', () => {
    expect(winPercent({ type: 'cp', value: 100 })).toBeCloseTo(59.1, 1);
  });
});
