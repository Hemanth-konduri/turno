'use client';

import { useRef, type ClipboardEvent, type KeyboardEvent } from 'react';
import { cn } from '@/lib/utils';

interface OtpDigitInputProps {
  idPrefix?: string;
  value: string;
  onChange: (nextValue: string) => void;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
}

export function OtpDigitInput({
  idPrefix = 'otp-digit',
  value,
  onChange,
  disabled = false,
  invalid = false,
  describedBy,
}: OtpDigitInputProps) {
  const inputsRef = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? '');

  const setDigitAt = (index: number, char: string) => {
    const clean = char.replace(/\D/g, '').slice(-1);
    const arr = [...digits];
    arr[index] = clean;
    onChange(arr.join(''));
    if (clean && index < 5) {
      inputsRef.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (digits[index]) {
        const arr = [...digits];
        arr[index] = '';
        onChange(arr.join(''));
      } else if (index > 0) {
        inputsRef.current[index - 1]?.focus();
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      inputsRef.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      e.preventDefault();
      inputsRef.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData
      .getData('text')
      .replace(/\D/g, '')
      .slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    onChange(pasted);
    const focusIdx = Math.min(pasted.length, 5);
    inputsRef.current[focusIdx]?.focus();
  };

  return (
    <div className="grid grid-cols-6 gap-2 sm:gap-3">
      {digits.map((digit, index) => (
        <input
          key={index}
          id={index === 0 ? idPrefix : `${idPrefix}-${index + 1}`}
          ref={(el) => {
            inputsRef.current[index] = el;
          }}
          type="text"
          inputMode="numeric"
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          maxLength={1}
          disabled={disabled}
          value={digit}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          aria-label={`OTP digit ${index + 1} of 6`}
          onChange={(e) => setDigitAt(index, e.target.value)}
          onKeyDown={(e) => handleKeyDown(index, e)}
          onPaste={handlePaste}
          className={cn(
            'h-12 sm:h-14 w-full rounded-2xl bg-ghost border text-center font-mono text-lg font-bold text-ink tabular-nums transition-all focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25 disabled:opacity-50',
            invalid
              ? 'border-destructive bg-rose-50/40 focus-visible:border-destructive'
              : 'border-black/[0.1] focus-visible:border-ink',
          )}
        />
      ))}
    </div>
  );
}
