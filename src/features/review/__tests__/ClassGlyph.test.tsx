import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ClassGlyph } from '../ClassGlyph.tsx';
import type { MoveClass } from '../types.ts';

const CASES: [MoveClass, string][] = [
  ['book', ''],
  ['excellent', ''],
  ['brilliant', '!!'],
  ['great', '!'],
  ['best', '★'],
  ['good', '✓'],
  ['inaccuracy', '?!'],
  ['mistake', '?'],
  ['miss', '✗'],
  ['blunder', '??'],
  ['forced', '□'],
];

describe('ClassGlyph', () => {
  it.each(CASES)('renders each class without emoji (%s)', (cls, expected) => {
    const { container } = render(<ClassGlyph cls={cls} />);
    const root = container.firstElementChild as Element;
    const svg = root.tagName.toLowerCase() === 'svg' ? root : root.querySelector('svg');
    expect(root).toHaveAttribute('aria-hidden', 'true');
    expect(root.textContent).not.toMatch(/📖|👍/u);
    if (cls === 'book' || cls === 'excellent') expect(svg).toHaveClass(cls === 'book' ? 'lucide-book-open' : 'lucide-thumbs-up');
    else expect(root.textContent).toBe(expected);
  });
});
