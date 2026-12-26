'use client';

import { ArrowUpRight } from 'lucide-react';
import { cn } from '@/lib/utils';

interface SpinBadgeProps {
  text: string;
  bgColor?: string;
  textColor?: string;
  size?: 'sm' | 'md' | 'lg';
  onClick?: () => void;
  href?: string;
  type?: 'button' | 'submit';
  disabled?: boolean;
  className?: string;
  ariaLabel: string;
}

export function SpinBadge({
  text,
  bgColor = '#f4bdb8',
  textColor = '#23214f',
  size = 'md',
  onClick,
  href,
  type = 'button',
  disabled = false,
  className,
  ariaLabel,
}: SpinBadgeProps) {
  const sizeClass =
    size === 'sm'
      ? 'h-24 w-24'
      : size === 'lg'
        ? 'h-36 w-36 sm:h-40 sm:w-40'
        : 'h-28 w-28 sm:h-32 sm:w-32';

  const repeated = `${text} · ${text} · `;
  const pathId = `spin-path-${text.replace(/[^a-z0-9]/gi, '').toLowerCase()}-${size}`;

  const inner = (
    <span
      style={{ backgroundColor: bgColor, color: textColor }}
      className={cn(
        'relative flex items-center justify-center rounded-full shadow-soft hand-filter-soft transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 select-none',
        sizeClass,
      )}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 120 120"
        className="animate-spin-badge h-[88%] w-[88%]"
      >
        <defs>
          <path
            id={pathId}
            d="M 60, 60 m -44, 0 a 44,44 0 1,1 88,0 a 44,44 0 1,1 -88,0"
          />
        </defs>
        <text
          fill="currentColor"
          className="font-hand text-[12.5px] tracking-[1.6px]"
          style={{ stroke: 'currentColor', strokeWidth: '0.6px' }}
        >
          <textPath href={`#${pathId}`} startOffset="0%">
            {repeated}
          </textPath>
        </text>
      </svg>

      <span
        aria-hidden="true"
        className="absolute inset-0 flex items-center justify-center transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
      >
        <ArrowUpRight className="h-5 w-5 stroke-[2]" />
      </span>
    </span>
  );

  if (href) {
    return (
      <a
        href={href}
        aria-label={ariaLabel}
        className={cn(
          'group inline-block rounded-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2',
          className,
        )}
      >
        {inner}
      </a>
    );
  }

  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      aria-label={ariaLabel}
      className={cn(
        'group inline-block rounded-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 disabled:opacity-60',
        className,
      )}
    >
      {inner}
    </button>
  );
}
