import type { KeyboardEvent, ReactNode } from 'react';
import { cn } from '../../lib/cn.ts';
import type { LucideIcon } from './icons.ts';
import { nextTabIndex, tabClass, tabListClass, tabStopIndex } from './tabStyles.ts';

export interface SegmentedOption<V extends string> {
  value: V;
  label: ReactNode;
  icon?: LucideIcon;
  disabled?: boolean;
}

const SIZES = { sm: 'h-8 px-3', md: 'h-10 px-4' };

export function SegmentedControl<V extends string>({
  'aria-label': ariaLabel,
  options,
  value,
  onChange,
  size = 'sm',
  className,
}: {
  'aria-label': string;
  options: readonly SegmentedOption<V>[];
  value: V;
  onChange: (value: V) => void;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const stop = tabStopIndex(options, options.findIndex((option) => option.value === value));

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const next = nextTabIndex(event, options, stop, true);
    if (next === null) return;
    event.preventDefault();
    event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')[next].focus();
    onChange(options[next].value);
  }

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      // Radios wrap onto a new line in a narrow group instead of scrolling like a tab list.
      className={cn(tabListClass('segmented'), 'flex-wrap', className)}
      onKeyDown={handleKeyDown}
    >
      {options.map(({ value: option, label: text, icon: Icon, disabled }, index) => {
        const checked = option === value;
        return (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={index === stop ? 0 : -1}
            disabled={disabled}
            className={cn(tabClass('segmented', checked), SIZES[size])}
            onClick={() => onChange(option)}
          >
            {Icon && <Icon size={16} aria-hidden="true" />}
            {text}
          </button>
        );
      })}
    </div>
  );
}
