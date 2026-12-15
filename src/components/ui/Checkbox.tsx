import { useEffect, useId, useRef, type ChangeEvent, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '../../lib/cn.ts';

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: ReactNode;
  description?: ReactNode;
  indeterminate?: boolean;
}

export function Checkbox({
  label,
  description,
  indeterminate,
  id,
  'aria-describedby': describedBy,
  className,
  onChange,
  ...rest
}: CheckboxProps) {
  const ref = useRef<HTMLInputElement>(null);
  const isIndeterminate = Boolean(indeterminate);
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const descriptionId = `${inputId}-description`;
  const hasDescription = Boolean(description);

  // A native click clears the DOM flag, so re-apply it after every render.
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = isIndeterminate;
  });

  // Covers a parent that handles the click without re-rendering.
  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    onChange?.(event);
    if (ref.current && isIndeterminate) ref.current.indeterminate = true;
  };

  // The label names the input; the description stays outside it and only describes.
  return (
    <div className="flex items-start gap-2 text-sm text-fg has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60">
      <input
        ref={ref}
        type="checkbox"
        id={inputId}
        aria-describedby={[describedBy, hasDescription && descriptionId].filter(Boolean).join(' ') || undefined}
        className={cn('h-4 w-4 accent-accent', className)}
        {...rest}
        onChange={handleChange}
      />
      <div className="flex flex-col">
        <label htmlFor={inputId}>{label}</label>
        {hasDescription && (
          <span id={descriptionId} className="text-fg-muted">
            {description}
          </span>
        )}
      </div>
    </div>
  );
}
