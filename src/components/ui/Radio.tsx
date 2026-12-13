import type { InputHTMLAttributes, ReactNode } from 'react';
import { cn } from '../../lib/cn.ts';

export interface RadioProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: ReactNode;
  description?: ReactNode;
}

export function Radio({ label, description, className, ...rest }: RadioProps) {
  return (
    <label className="flex items-start gap-2 text-sm text-fg has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60">
      <input type="radio" className={cn('h-4 w-4 accent-accent', className)} {...rest} />
      <span className="flex flex-col">
        <span>{label}</span>
        {description && <span className="text-fg-muted">{description}</span>}
      </span>
    </label>
  );
}
