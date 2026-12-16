import { useLayoutEffect, useRef, type FocusEvent, type KeyboardEvent, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { cn } from '../../lib/cn.ts';
import { keepInView } from '../../lib/keepInView.ts';
import type { LucideIcon } from './icons.ts';
import { nextTabIndex, TAB_SIZES, tabClass, tabListClass, tabStopIndex, type TabVariant } from './tabStyles.ts';

export interface TabItem<K extends string> {
  key: K;
  label: ReactNode;
  icon?: LucideIcon;
  count?: number;
  disabled?: boolean;
}

export interface TabsProps<K extends string> {
  id: string;
  'aria-label': string;
  items: readonly TabItem<K>[];
  value: K;
  onChange: (key: K) => void;
  variant?: TabVariant;
  className?: string;
}

// The list's padding: room for the 2px focus outline and its 2px offset around a tab.
const FOCUS_SLACK = 4;

export function Tabs<K extends string>({
  id,
  'aria-label': ariaLabel,
  items,
  value,
  onChange,
  variant = 'underline',
  className,
}: TabsProps<K>) {
  const listRef = useRef<HTMLDivElement>(null);
  const stop = tabStopIndex(items, items.findIndex((item) => item.key === value));

  // Bring the active tab, focus ring included, fully into a list that scrolls sideways.
  useLayoutEffect(() => {
    const list = listRef.current;
    const tab = document.getElementById(`${id}-tab-${value}`);
    if (list && tab && list.contains(tab)) keepInView(list, tab, 'x', FOCUS_SLACK);
  }, [id, value]);

  function handleKeyDown(event: KeyboardEvent) {
    const next = nextTabIndex(event, items, stop);
    if (next === null) return;
    event.preventDefault();
    const { key } = items[next];
    document.getElementById(`${id}-tab-${key}`)?.focus();
    onChange(key);
  }

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={ariaLabel}
      className={cn(tabListClass(variant), className)}
      onKeyDown={handleKeyDown}
    >
      {items.map(({ key, label: text, icon: Icon, count, disabled }, index) => {
        const active = key === value;
        return (
          <button
            key={key}
            type="button"
            role="tab"
            id={`${id}-tab-${key}`}
            aria-controls={`${id}-panel-${key}`}
            aria-selected={active}
            tabIndex={index === stop ? 0 : -1}
            disabled={disabled}
            className={cn(tabClass(variant, active), TAB_SIZES[variant])}
            onClick={() => onChange(key)}
          >
            {Icon && <Icon size={16} aria-hidden="true" />}
            {text}
            {count !== undefined && <span className="text-fg-muted tabular-nums"> {count}</span>}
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
      tabIndex={active ? 0 : undefined}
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
  'aria-label': ariaLabel,
  items,
  variant = 'underline',
  className,
}: {
  'aria-label': string;
  items: readonly LinkTabItem[];
  variant?: TabVariant;
  className?: string;
}) {
  const navRef = useRef<HTMLElement>(null);
  const { pathname } = useLocation();

  // Bring the current route's tab, focus ring included, fully into a list that scrolls sideways.
  useLayoutEffect(() => {
    const nav = navRef.current;
    const current = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (nav && current) keepInView(nav, current, 'x', FOCUS_SLACK);
  }, [pathname]);

  // Every link is a Tab stop: the one that takes focus comes whole into view, ring included,
  // where the browser would leave a partly hidden link as it is.
  function handleFocus(event: FocusEvent<HTMLElement>) {
    const nav = navRef.current;
    if (nav && event.target !== nav) keepInView(nav, event.target, 'x', FOCUS_SLACK);
  }

  return (
    <nav ref={navRef} aria-label={ariaLabel} className={cn(tabListClass(variant), className)} onFocus={handleFocus}>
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
