/** Tab class strings and keyboard navigation, shared by Tabs, LinkTabs and SegmentedControl. */
import type { KeyboardEvent } from 'react';
import { cn } from '../../lib/cn.ts';

export type TabVariant = 'underline' | 'segmented';

const TAB_BASE =
  'inline-flex items-center justify-center gap-2 text-sm font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50';

const TAB_VARIANTS: Record<TabVariant, { list: string; tab: string; active: string; inactive: string }> = {
  underline: {
    list: 'flex gap-1 border-b border-line',
    tab: '-mb-px',
    active: 'border-b-2 border-accent text-fg',
    inactive: 'border-b-2 border-transparent text-fg-muted hover:text-fg',
  },
  segmented: {
    list: 'inline-flex rounded-control bg-surface-2 p-0.5',
    tab: 'rounded-[4px]',
    active: 'bg-surface text-fg shadow-sm',
    inactive: 'text-fg-muted hover:text-fg',
  },
};

export const TAB_SIZES: Record<TabVariant, string> = { underline: 'h-10 px-3', segmented: 'h-8 px-3' };

export function tabListClass(variant: TabVariant): string {
  return TAB_VARIANTS[variant].list;
}

export function tabClass(variant: TabVariant, active: boolean): string {
  const styles = TAB_VARIANTS[variant];
  return cn(TAB_BASE, styles.tab, active ? styles.active : styles.inactive);
}

/**
 * Index that ArrowLeft/ArrowRight (circular) or Home/End should move to, skipping disabled
 * items. `null` when the key is not a navigation key, so the browser keeps handling it.
 */
export function nextTabIndex(
  event: KeyboardEvent,
  items: readonly { disabled?: boolean }[],
  current: number,
): number | null {
  if (event.altKey || event.ctrlKey || event.metaKey) return null;
  const enabled = items.flatMap((item, index) => (item.disabled ? [] : [index]));
  if (enabled.length === 0) return null;
  const last = enabled[enabled.length - 1];
  switch (event.key) {
    case 'ArrowRight':
      return enabled.find((index) => index > current) ?? enabled[0];
    case 'ArrowLeft':
      return enabled.filter((index) => index < current).pop() ?? last;
    case 'Home':
      return enabled[0];
    case 'End':
      return last;
    default:
      return null;
  }
}
