import type { ReactNode } from 'react';
import { cn } from '../../lib/cn.ts';
import { Radio } from './Radio.tsx';

export interface RadioTileProps {
  name: string;
  value: string;
  checked: boolean;
  onSelect: () => void;
  label: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
}

/**
 * A radio as a tile: a pointer click anywhere in it selects, and the radio stays the only keyboard
 * and screen reader control. `children` sit under the label, indented to its text.
 */
export function RadioTile({ name, value, checked, onSelect, label, description, children }: RadioTileProps) {
  return (
    <div
      onClick={onSelect}
      className={cn(
        'cursor-pointer rounded-control border px-3 py-2 transition-colors duration-150 motion-reduce:transition-none',
        checked ? 'border-accent bg-accent-soft' : 'border-line hover:border-line-strong',
      )}
    >
      <Radio name={name} value={value} checked={checked} onChange={onSelect} label={label} description={description} />
      {children && <div className="mt-2 pl-6">{children}</div>}
    </div>
  );
}
