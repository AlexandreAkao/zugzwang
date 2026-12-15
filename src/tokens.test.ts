/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { THEME_COLORS } from './lib/theme.ts';
import { CLASS_COLOR, CLASS_TEXT } from './features/review/labels.ts';
import { MOVE_CLASSES, type MoveClass } from './features/review/types.ts';

// Vitest runs from the project root; under jsdom import.meta.url is not a file: URL.
const css = readFileSync(join(process.cwd(), 'src', 'index.css'), 'utf8');

const TOKENS = ['page','surface','surface-2','line','line-strong','fg','fg-muted','fg-subtle','accent','accent-hover','accent-fg','accent-hover-fg','accent-text','accent-on-soft','success','success-text','danger','danger-fg','danger-text','warning','warning-text','info','info-text','board-light','board-dark'];

// State tone -> the ink used for text on its 14% tint.
const TINT_INK: [tone: string, ink: string][] = [
  ['accent', 'accent-on-soft'],
  ['success', 'success-text'],
  ['danger', 'danger-text'],
  ['warning', 'warning-text'],
  ['info', 'info-text'],
];

// Move-class text ink per theme: [dark, light].
const CLASS_TEXT_HEX: Record<MoveClass, [string, string]> = {
  book: ['#e3bd90', '#634122'],
  brilliant: ['#58dcd6', '#005957'],
  great: ['#9dc3ff', '#214682'],
  best: ['#55df85', '#005828'],
  excellent: ['#87ecac', '#185d31'],
  good: ['#c3d3e8', '#394b63'],
  inaccuracy: ['#facc15', '#674d00'],
  mistake: ['#fbab65', '#7c3700'],
  miss: ['#ff9fce', '#842356'],
  blunder: ['#ff938f', '#912523'],
  forced: ['#cfcfd7', '#484851'],
};

// Text between `selector {` and its matching closing brace.
function block(source: string, selector: string): string {
  const start = source.indexOf(`${selector} {`);
  if (start === -1) throw new Error(`selector not found: ${selector}`);
  const open = source.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}') {
      depth--;
      if (depth === 0) return source.slice(open + 1, i);
    }
  }
  throw new Error(`unclosed block: ${selector}`);
}

// The #rrggbb value of --zz-<name> inside a block.
function hex(source: string, name: string): string {
  const match = source.match(new RegExp(`--zz-${name}:\\s*(#[0-9a-f]{6})`));
  if (!match) throw new Error(`token not found: --zz-${name}`);
  return match[1];
}

// `front` composited at `alpha` over the opaque `back`, as sRGB #rrggbb (each channel rounded after compositing).
function mix(front: string, back: string, alpha: number): string {
  const channel = (color: string, i: number) => parseInt(color.slice(i, i + 2), 16);
  return `#${[1, 3, 5]
    .map((i) => Math.round(channel(front, i) * alpha + channel(back, i) * (1 - alpha)).toString(16).padStart(2, '0'))
    .join('')}`;
}

// WCAG 2.1 relative luminance of a #rrggbb color.
function luminance(color: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(color.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// WCAG 2.1 contrast ratio between two #rrggbb colors.
function contrast(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

describe('design tokens', () => {
  // Spec §7.1 reserves fg-subtle for decoration or text at least 14px tall.
  // Informative text up to and including 14px still needs 4.5:1 (fg-muted).
  it.each([':root', '[data-theme="light"]'])('keeps 3:1 for large subtle text in %s', (selector) => {
    const b = block(css, selector);
    expect(contrast(hex(b, 'fg-subtle'), hex(b, 'page'))).toBeGreaterThanOrEqual(3);
    expect(contrast(hex(b, 'fg-subtle'), hex(b, 'surface'))).toBeGreaterThanOrEqual(3);
  });

  it('defines every token for both themes', () => {
    for (const name of TOKENS) {
      expect(block(css, ':root')).toMatch(new RegExp(`--zz-${name}:\\s*#[0-9a-f]{6}`));
      expect(block(css, '[data-theme="light"]')).toMatch(new RegExp(`--zz-${name}:\\s*#[0-9a-f]{6}`));
    }
  });

  it('exposes the tokens to Tailwind through @theme inline', () => {
    const theme = block(css, '@theme inline');
    for (const name of TOKENS.filter((n) => !n.startsWith('board-'))) expect(theme).toContain(`--color-${name}: var(--zz-${name})`);
    for (const name of ['accent','success','danger','warning','info']) expect(theme).toContain(`--color-${name}-soft: var(--zz-${name}-soft)`);
  });

  it.each([':root', '[data-theme="light"]'])('keeps 4.5:1 for small text in %s', (selector) => {
    const b = block(css, selector);
    expect(contrast(hex(b,'fg'), hex(b,'page'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(hex(b,'fg'), hex(b,'surface'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(hex(b,'fg-muted'), hex(b,'page'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(hex(b,'fg-muted'), hex(b,'surface'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(hex(b,'accent-fg'), hex(b,'accent'))).toBeGreaterThanOrEqual(4.5);
    for (const name of ['accent-text','success','danger','warning','info']) expect(contrast(hex(b,name), hex(b,'page'))).toBeGreaterThanOrEqual(4.5);
  });

  it('checks text on the actual surfaces and tints', () => {
    for (const b of [block(css, ':root'), block(css, '[data-theme="light"]')]) {
      for (const base of ['page', 'surface', 'surface-2']) {
        for (const name of ['fg', 'fg-muted']) expect(contrast(hex(b, name), hex(b, base))).toBeGreaterThanOrEqual(4.5);
        for (const [tone, ink] of TINT_INK) {
          expect(b).toContain(`--zz-${tone}-soft: color-mix(in srgb, var(--zz-${tone}) 14%, transparent)`);
          const tint = mix(hex(b, tone), hex(b, base), 0.14);
          for (const name of [ink, 'fg']) expect(contrast(hex(b, name), tint)).toBeGreaterThanOrEqual(4.5);
          expect(contrast(hex(b, ink), hex(b, base))).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  it('checks button hovers', () => {
    for (const b of [block(css, ':root'), block(css, '[data-theme="light"]')]) {
      expect(contrast(hex(b, 'danger-fg'), hex(b, 'danger'))).toBeGreaterThanOrEqual(4.5);
      expect(contrast(hex(b, 'accent-hover-fg'), hex(b, 'accent-hover'))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('keeps class text and filled badges legible', () => {
    const themes = [block(css, ':root'), block(css, '[data-theme="light"]')];
    for (const c of MOVE_CLASSES) {
      expect(CLASS_TEXT[c]).toBe(`var(--zz-class-${c}-text)`);
      themes.forEach((b, i) => {
        expect(hex(b, `class-${c}-text`)).toBe(CLASS_TEXT_HEX[c][i]);
        expect(hex(b, 'class-fg')).toBe('#101010');
        expect(contrast(hex(b, `class-${c}-text`), hex(b, 'surface'))).toBeGreaterThanOrEqual(4.5);
        expect(contrast(hex(b, `class-${c}-text`), hex(b, 'surface-2'))).toBeGreaterThanOrEqual(4.5);
        // The selected move in a move list sits on the accent tint.
        expect(contrast(hex(b, 'class-' + c + '-text'), mix(hex(b, 'accent'), hex(b, 'surface'), 0.14))).toBeGreaterThanOrEqual(4.5);
        expect(contrast(hex(b, 'class-fg'), CLASS_COLOR[c])).toBeGreaterThanOrEqual(4.5);
      });
    }
  });

  it('keeps THEME_COLORS (the browser theme-color) equal to each theme\'s page color', () => {
    expect(THEME_COLORS.dark).toBe(hex(block(css, ':root'), 'page'));
    expect(THEME_COLORS.light).toBe(hex(block(css, '[data-theme="light"]'), 'page'));
  });

  it('keeps the bridge aliases for the old classes, marked for removal', () => {
    expect(css).toContain('/* bridge: remove in phase 5 */');
    expect(block(css, '@theme inline')).toContain('--color-zinc-900: var(--zz-surface)');
  });
});
