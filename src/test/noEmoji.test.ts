import { describe, expect, it } from 'vitest';

type Sources = Record<string, string>;

const messages: Sources = import.meta.glob<string>(['/src/**/messages.ts', '/src/features/review/labels.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
});
const components: Sources = import.meta.glob<string>(['/src/**/*.tsx', '!/src/**/*.test.tsx', '!/src/**/__tests__/**'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

const PICTOGRAPHIC = /\p{Extended_Pictographic}/gu;
/** Chess pieces (U+2654–U+265F) and the "best move" star are content, not emoji. */
const isContent = (char: string) => char === '★' || (char >= '\u2654' && char <= '\u265F');

/** `file: chars` for every file with an emoji. */
function emojiIn(sources: Sources): string[] {
  return Object.entries(sources).flatMap(([file, text]) => {
    const found = [...text.matchAll(PICTOGRAPHIC)].map(([c]) => c).filter((c) => !isContent(c));
    return found.length ? [`${file}: ${found.join(' ')}`] : [];
  });
}

describe('no emoji in the interface', () => {
  it('scans the files', () => {
    expect(Object.keys(messages)).toContain('/src/features/tactics/messages.ts');
    expect(Object.keys(messages)).toContain('/src/features/review/labels.ts');
    expect(Object.keys(components)).toContain('/src/features/tactics/TacticsPage.tsx');
    expect(Object.keys(components).some((f) => f.includes('.test.'))).toBe(false);
  });

  it('keeps emoji out of the messages', () => {
    expect(emojiIn(messages)).toEqual([]);
  });

  it('keeps emoji out of the components', () => {
    expect(emojiIn(components)).toEqual([]);
  });

  it('ends no message with an arrow', () => {
    const arrows = Object.entries(messages)
      .filter(([file]) => file.endsWith('/messages.ts'))
      .filter(([, text]) => / [→↗][`'"]/u.test(text) || text.includes('↶'))
      .map(([file]) => file);
    expect(arrows).toEqual([]);
  });
});
