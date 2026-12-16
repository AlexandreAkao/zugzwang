import { expect } from 'vitest';

/**
 * Whether `el` draws a bordered card: a Card, a default Stat or an EmptyState that is not bare.
 * jsdom applies no CSS, so the border is read from the kit's classes, here and nowhere else.
 */
function isBorderedCard(el: Element): boolean {
  return el.classList.contains('rounded-card') && el.classList.contains('border');
}

/** "No bordered card inside a card": under `root`, itself included, no bordered card holds another. */
export function expectNoCardInCard(root: Element): void {
  const cards = [root, ...root.querySelectorAll('*')].filter(isBorderedCard);
  const nested = cards.filter((card) => cards.some((outer) => outer !== card && outer.contains(card)));
  expect(nested.map((card) => card.textContent?.trim().slice(0, 40))).toEqual([]);
}
