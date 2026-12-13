import type { KeyboardEvent, ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { cn } from '../../lib/cn.ts';
import type { LucideIcon } from './icons.ts';

type TabVariant = 'underline' | 'segmented';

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

const TAB_SIZES: Record<TabVariant, string> = { underline: 'h-10 px-3', segmented: 'h-8 px-3' };

// Shared with SegmentedControl; not components, so Fast Refresh needs the opt-out.
// eslint-disable-next-line react-refresh/only-export-components
export function tabListClass(variant: TabVariant): string {
  return TAB_VARIANTS[variant].list;
}

// eslint-disable-next-line react-refresh/only-export-components
export function tabClass(variant: TabVariant, active: boolean): string {
  const styles = TAB_VARIANTS[variant];
  return cn(TAB_BASE, styles.tab, active ? styles.active : styles.inactive);
}

/**
 * Index that ArrowLeft/ArrowRight (circular) or Home/End should move to, skipping disabled
 * items. `null` when the key is not a navigation key, so the browser keeps handling it.
 */
// eslint-disable-next-line react-refresh/only-export-components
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

export interface TabItem<K extends string> {
  key: K;
  label: ReactNode;
  icon?: LucideIcon;
  count?: number;
  disabled?: boolean;
}

export interface TabsProps<K extends string> {
  id: string;
  label: string;
  items: readonly TabItem<K>[];
  value: K;
  onChange: (key: K) => void;
  variant?: TabVariant;
  className?: string;
}

export function Tabs<K extends string>({
  id,
  label,
  items,
  value,
  onChange,
  variant = 'underline',
  className,
}: TabsProps<K>) {
  function handleKeyDown(event: KeyboardEvent) {
    const next = nextTabIndex(event, items, items.findIndex((item) => item.key === value));
    if (next === null) return;
    event.preventDefault();
    const { key } = items[next];
    document.getElementById(`${id}-tab-${key}`)?.focus();
    onChange(key);
  }

  return (
    <div role="tablist" aria-label={label} className={cn(tabListClass(variant), className)} onKeyDown={handleKeyDown}>
      {items.map(({ key, label: text, icon: Icon, count, disabled }) => {
        const active = key === value;
        return (
          <button
            key={key}
            type="button"
            role="tab"
            id={`${id}-tab-${key}`}
            aria-controls={`${id}-panel-${key}`}
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            disabled={disabled}
            className={cn(tabClass(variant, active), TAB_SIZES[variant])}
            onClick={() => onChange(key)}
          >
            {Icon && <Icon size={16} aria-hidden="true" />}
            {text}
            {count !== undefined && <span className="text-fg-subtle tabular-nums"> {count}</span>}
          </button>
        );
      })}
    </div>
  );
}

export interface TabPanelProps {
  id: string;
  tabKey: string;
  activeKey: string;
  keepMounted?: boolean;
  className?: string;
  children: ReactNode;
}

// The element stays when inactive so the tab's aria-controls always resolves.
export function TabPanel({ id, tabKey, activeKey, keepMounted = false, className, children }: TabPanelProps) {
  const active = tabKey === activeKey;
  return (
    <div
      role="tabpanel"
      id={`${id}-panel-${tabKey}`}
      aria-labelledby={`${id}-tab-${tabKey}`}
      hidden={!active}
      className={className}
    >
      {(active || keepMounted) && children}
    </div>
  );
}

export interface LinkTabItem {
  to: string;
  label: ReactNode;
  end?: boolean;
  icon?: LucideIcon;
}

export function LinkTabs({
  label,
  items,
  variant = 'underline',
  className,
}: {
  label: string;
  items: readonly LinkTabItem[];
  variant?: TabVariant;
  className?: string;
}) {
  return (
    <nav aria-label={label} className={cn(tabListClass(variant), className)}>
      {items.map(({ to, label: text, end, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) => cn(tabClass(variant, isActive), TAB_SIZES[variant])}
        >
          {Icon && <Icon size={16} aria-hidden="true" />}
          {text}
        </NavLink>
      ))}
    </nav>
  );
}
