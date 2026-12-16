/**
 * Asserts that the headings under `root` start at `h1` and never skip a level on the way down:
 * each one is at most one level deeper than the one before it. Screen-reader-only headings count,
 * since they are what a screen reader lists.
 */
export function expectHeadingOrder(root: HTMLElement = document.body): void {
  const headings = [...root.querySelectorAll<HTMLElement>('h1, h2, h3, h4, h5, h6')].map((el) => ({
    level: Number(el.tagName[1]),
    text: el.textContent?.trim() ?? '',
  }));
  const problem =
    headings.length === 0
      ? 'no headings'
      : headings[0].level !== 1
        ? `starts at h${headings[0].level}`
        : headings.findIndex((h, i) => i > 0 && h.level > headings[i - 1].level + 1) > 0
          ? 'skips a level'
          : null;
  if (problem) {
    const sequence = headings.map((h) => `h${h.level} "${h.text}"`).join(' → ');
    throw new Error(`Heading order ${problem}: ${sequence || '(none)'}`);
  }
}
