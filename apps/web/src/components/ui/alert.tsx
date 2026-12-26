import * as React from 'react';
import { cn } from '@/lib/utils';

export type AlertVariant = 'destructive' | 'success' | 'info';

const ALERT_CLASSES: Record<AlertVariant, string> = {
  destructive: 'bg-rose-50/90 border-rose-200 text-rose-950',
  success: 'bg-honeydew/90 border-emerald-200 text-emerald-950',
  info: 'bg-alice/90 border-sky-200 text-sky-950',
};

export interface AlertProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: AlertVariant;
}

export const Alert = React.forwardRef<HTMLDivElement, AlertProps>(
  ({ className, variant = 'info', ...props }, ref) => (
    <div
      ref={ref}
      className={cn(
        'rounded-2xl border px-4 py-3 text-xs leading-relaxed focus:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        ALERT_CLASSES[variant],
        className,
      )}
      {...props}
    />
  ),
);
Alert.displayName = 'Alert';

export function AlertTitle({
  className,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={cn('text-xs font-bold tracking-tight', className)}
      {...props}
    />
  );
}

export function AlertDescription({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('mt-1 text-xs', className)} {...props} />;
}
