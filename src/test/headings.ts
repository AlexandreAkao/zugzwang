/**
 * Asserts that the headings under `root`, in document order, start at `h1` and never skip a level on
 * the way down: each one is at most one level deeper than the one before it. `sr-only` headings and
 * those in hidden tab panels count too, so this checks the document outline, not only what a screen
 * reader lists at the moment; it holds because each tab panel starts with its own `h2`.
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
