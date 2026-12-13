import { useEffect, useRef, type ChangeEvent, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '../../lib/cn.ts';

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: ReactNode;
  description?: ReactNode;
  indeterminate?: boolean;
}

export function Checkbox({ label, description, indeterminate, className, onChange, ...rest }: CheckboxProps) {
  const ref = useRef<HTMLInputElement>(null);
  const isIndeterminate = Boolean(indeterminate);

  // A native click clears the DOM flag, so re-apply it after every render.
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = isIndeterminate;
  });

  // Covers a parent that handles the click without re-rendering.
  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    onChange?.(event);
    if (ref.current && isIndeterminate) ref.current.indeterminate = true;
  };

  return (
    <label className="flex items-start gap-2 text-sm text-fg has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60">
      <input
        ref={ref}
        type="checkbox"
        className={cn('h-4 w-4 accent-accent', className)}
        {...rest}
        onChange={handleChange}
      />
      <span className="flex flex-col">
        <span>{label}</span>
        {description && <span className="text-fg-muted">{description}</span>}
      </span>
    </label>
  );
}
