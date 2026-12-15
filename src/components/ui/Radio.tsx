import { useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '../../lib/cn.ts';

export interface RadioProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: ReactNode;
  description?: ReactNode;
}

export function Radio({ label, description, id, 'aria-describedby': describedBy, className, ...rest }: RadioProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const descriptionId = `${inputId}-description`;
  const hasDescription = Boolean(description);

  // The label names the input; the description stays outside it and only describes.
  return (
    <div className="flex items-start gap-2 text-sm text-fg has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60">
      <input
        type="radio"
        id={inputId}
        aria-describedby={[describedBy, hasDescription && descriptionId].filter(Boolean).join(' ') || undefined}
        className={cn('h-4 w-4 accent-accent', className)}
        {...rest}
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
