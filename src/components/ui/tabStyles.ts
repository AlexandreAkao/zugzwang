/** Tab class strings and keyboard navigation, shared by Tabs, LinkTabs and SegmentedControl. */
import type { KeyboardEvent } from 'react';
import { cn } from '../../lib/cn.ts';

export type TabVariant = 'underline' | 'segmented';

// Labels stay on one line; a list wider than its container scrolls instead of squeezing them.
const TAB_BASE =
  'inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap text-sm font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50';

// Scrolling clips overflow, so the list keeps 4px inside for the 2px focus outline and its 2px offset.
const LIST_BASE = 'max-w-full overflow-x-auto p-1';

const TAB_VARIANTS: Record<TabVariant, { list: string; tab: string; active: string; inactive: string }> = {
  // The baseline and the active bar are painted inside the list's padding box, where the scroll
  // container does not clip them: a 1px line at its bottom edge, and a 2px bar that reaches down
  // through the 4px padding to cover it. `tabs-underline` (index.css) paints the baseline and the
  // shadows that hint a list scrolls on.
  underline: {
    list: 'flex gap-1 tabs-underline',
    tab: 'relative after:absolute after:inset-x-0 after:-bottom-1 after:h-0.5 after:transition-colors after:duration-150',
    active: 'text-fg after:bg-accent',
    inactive: 'text-fg-muted after:bg-transparent hover:text-fg',
  },
  segmented: {
    list: 'inline-flex rounded-control bg-surface-2',
    tab: 'rounded-[4px]',
    active: 'bg-surface text-fg shadow-sm',
    inactive: 'text-fg-muted hover:text-fg',
  },
};

export const TAB_SIZES: Record<TabVariant, string> = { underline: 'h-10 px-3', segmented: 'h-8 px-3' };

export function tabListClass(variant: TabVariant): string {
  return cn(TAB_VARIANTS[variant].list, LIST_BASE);
}

export function tabClass(variant: TabVariant, active: boolean): string {
  const styles = TAB_VARIANTS[variant];
  return cn(TAB_BASE, styles.tab, active ? styles.active : styles.inactive);
}

/**
 * Index of the item that holds the tab stop: the selected one when it is enabled, otherwise the
 * first enabled item, so a missing or disabled value still leaves the group reachable. -1 when
 * every item is disabled.
 */
export function tabStopIndex(items: readonly { disabled?: boolean }[], selected: number): number {
  if (selected >= 0 && !items[selected]?.disabled) return selected;
  return items.findIndex((item) => !item.disabled);
}

/**
 * Index that ArrowLeft/ArrowRight (circular) or Home/End should move to, skipping disabled
 * items. With `vertical`, ArrowUp/ArrowDown move like ArrowLeft/ArrowRight, as in a native radio
 * group. `null` when the key is not a navigation key, so the browser keeps handling it.
 */
export function nextTabIndex(
  event: KeyboardEvent,
  items: readonly { disabled?: boolean }[],
  current: number,
  vertical = false,
): number | null {
  if (event.altKey || event.ctrlKey || event.metaKey) return null;
  const enabled = items.flatMap((item, index) => (item.disabled ? [] : [index]));
  if (enabled.length === 0) return null;
  const last = enabled[enabled.length - 1];
  const next = () => enabled.find((index) => index > current) ?? enabled[0];
  const previous = () => enabled.filter((index) => index < current).pop() ?? last;
  switch (event.key) {
    case 'ArrowRight':
      return next();
    case 'ArrowLeft':
      return previous();
    case 'ArrowDown':
      return vertical ? next() : null;
    case 'ArrowUp':
      return vertical ? previous() : null;
    case 'Home':
      return enabled[0];
    case 'End':
      return last;
    default:
      return null;
  }
}
