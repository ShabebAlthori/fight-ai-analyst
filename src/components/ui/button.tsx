import { cn } from '@/lib/cn';
import type { ButtonHTMLAttributes } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'outline';
export type ButtonSize = 'sm' | 'md';

export function buttonClass(variant: ButtonVariant = 'secondary', size: ButtonSize = 'md', extra?: string) {
  return cn(
    'inline-flex items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap transition-colors disabled:opacity-50 disabled:pointer-events-none select-none',
    size === 'sm' ? 'h-8 px-3 text-xs' : 'h-10 px-4 text-sm',
    variant === 'primary' && 'bg-accent text-white hover:bg-accent-strong',
    variant === 'secondary' && 'bg-surface-3 text-ink hover:bg-line-strong',
    variant === 'outline' && 'border border-line-strong text-ink-2 hover:text-ink hover:border-muted',
    variant === 'ghost' && 'text-ink-2 hover:text-ink hover:bg-surface-2',
    extra,
  );
}

export function Button({
  variant = 'secondary',
  size = 'md',
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: ButtonSize }) {
  return <button className={buttonClass(variant, size, className)} {...props} />;
}
