/**
 * Scrolls `scroller` the least it takes to show `item` whole, with `slack` px to spare on both sides
 * of the axis. Only `scroller` moves: scrollIntoView would also scroll the page, even on mount.
 */
export function keepInView(scroller: HTMLElement, item: HTMLElement, axis: 'x' | 'y', slack = 0): void {
  const horizontal = axis === 'x';
  const box = item.getBoundingClientRect();
  const view = scroller.getBoundingClientRect();
  // The visible area starts inside the border and ends before a scrollbar.
  const start = horizontal ? view.left + scroller.clientLeft : view.top + scroller.clientTop;
  const end = start + (horizontal ? scroller.clientWidth : scroller.clientHeight);
  const first = (horizontal ? box.left : box.top) - slack;
  const last = (horizontal ? box.right : box.bottom) + slack;
  const shift = first < start ? first - start : last > end ? last - end : 0;
  if (shift === 0) return;
  if (horizontal) scroller.scrollLeft += shift;
  else scroller.scrollTop += shift;
}
