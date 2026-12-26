'use client';

import { useState } from 'react';
import { portal } from '@/lib/portal-client';

export function SignOut({ scope }: { scope: string }) {
  const [error, setError] = useState('');
  return (
    <>
      <button
        type="button"
        className="inline-flex min-h-11 items-center rounded-full border border-current/20 px-4 text-xs font-semibold transition hover:opacity-75"
        onClick={async () => {
          try {
            await portal(scope, 'auth/logout', {});
            location.assign(
              scope === 'admin'
                ? '/admin'
                : scope === 'business'
                  ? '/business/login'
                  : '/login',
            );
          } catch (e) {
            setError((e as Error).message);
          }
        }}
      >
        Sign out
      </button>
      {error && (
        <p role="alert" className="text-xs text-rose-600">
          {error}
        </p>
      )}
    </>
  );
}
