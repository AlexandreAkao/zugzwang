import { afterEach, describe, expect, it, vi } from 'vitest';
import { keepInView } from './keepInView.ts';

afterEach(() => vi.restoreAllMocks());

// jsdom has no layout: each element reports the rectangle it is given, and the scroller shows
// exactly that rectangle (no border, so clientTop and clientLeft stay 0).
function box(rect: DOMRect, client?: { width: number; height: number }): HTMLElement {
  const element = document.createElement('div');
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(rect);
  if (client) {
    Object.defineProperty(element, 'clientWidth', { value: client.width });
    Object.defineProperty(element, 'clientHeight', { value: client.height });
  }
  return element;
}

describe('keepInView', () => {
  // A scroller from y 100 to 140.
  const vertical = () => box(new DOMRect(0, 100, 200, 40), { width: 200, height: 40 });

  it('scrolls down just enough to show an item below', () => {
    const scroller = vertical();
    keepInView(scroller, box(new DOMRect(0, 130, 200, 20)), 'y');
    expect(scroller.scrollTop).toBe(10);
  });

  it('scrolls up just enough to show an item above', () => {
    const scroller = vertical();
    scroller.scrollTop = 20;
    keepInView(scroller, box(new DOMRect(0, 90, 200, 20)), 'y');
    expect(scroller.scrollTop).toBe(10);
  });

  it('leaves the scroll alone when the item is whole', () => {
    const scroller = vertical();
    scroller.scrollTop = 5;
    keepInView(scroller, box(new DOMRect(0, 110, 200, 20)), 'y');
    expect(scroller.scrollTop).toBe(5);
  });

  it('keeps the slack around the item on the x axis', () => {
    const scroller = box(new DOMRect(0, 0, 100, 40), { width: 100, height: 40 });
    keepInView(scroller, box(new DOMRect(90, 0, 40, 40)), 'x', 4);
    expect(scroller.scrollLeft).toBe(34);
  });
});
