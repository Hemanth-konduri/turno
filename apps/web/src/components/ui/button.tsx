import * as React from 'react';
import { cn } from '@/lib/utils';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'outline'
  | 'ghost'
  | 'destructive';

export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon' | 'pill';

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-primary text-primary-foreground hover:bg-black shadow-sm',
  secondary:
    'bg-isabelline text-ink border border-black/[0.08] hover:bg-latte',
  outline:
    'bg-white/95 text-ink border border-black/[0.08] shadow-card hover:bg-white',
  ghost:
    'bg-transparent text-ink-muted hover:text-ink hover:bg-black/[0.04]',
  destructive:
    'bg-destructive text-destructive-foreground hover:bg-red-700 shadow-sm',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-9 px-3.5 text-xs rounded-full',
  md: 'min-h-[44px] px-5 py-2.5 text-sm rounded-full',
  lg: 'min-h-[48px] px-6 py-3 text-sm rounded-full',
  icon: 'h-10 w-10 rounded-full p-0',
  pill: 'min-h-[44px] pl-5 pr-2 py-1.5 text-sm rounded-full',
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = 'primary',
      size = 'md',
      type = 'button',
      ...props
    },
    ref,
  ) => {
    return (
      <button
        ref={ref}
        type={type}
        className={cn(
          'inline-flex items-center justify-center gap-2 font-semibold cursor-pointer select-none transition-all duration-200 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-50 disabled:cursor-not-allowed',
          VARIANT_CLASSES[variant],
          SIZE_CLASSES[size],
          className,
        )}
        {...props}
      />
    );
  },
);
Button.displayName = 'Button';
