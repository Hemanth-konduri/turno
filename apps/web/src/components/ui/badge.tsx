import * as React from 'react';
import { cn } from '@/lib/utils';

export type BadgeVariant =
  | 'default'
  | 'mint'
  | 'alice'
  | 'magnolia'
  | 'latte'
  | 'isabelline'
  | 'destructive'
  | 'outline';

const BADGE_CLASSES: Record<BadgeVariant, string> = {
  default: 'bg-white/90 text-ink-muted border-black/[0.06] shadow-card',
  mint: 'mint-highlight text-emerald-950 border-emerald-200/80',
  alice: 'bg-alice text-sky-950 border-sky-200/80',
  magnolia: 'bg-magnolia text-purple-950 border-purple-200/80',
  latte: 'bg-latte text-amber-950 border-amber-200/80',
  isabelline: 'bg-isabelline text-ink border-black/[0.06]',
  destructive: 'bg-rose-50 text-rose-900 border-rose-200',
  outline: 'bg-transparent text-ink border-black/[0.12]',
};

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

export function Badge({
  className,
  variant = 'default',
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 rounded-full border px-3.5 py-1 text-xs font-medium whitespace-nowrap',
        BADGE_CLASSES[variant],
        className,
      )}
      {...props}
    />
  );
}
