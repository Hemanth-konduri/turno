'use client';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
export default function AccountError({ reset }: { reset: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <main role="alert" className="mx-auto max-w-xl px-6 py-32 text-sky-950">
      <h1 className="text-3xl font-bold">We couldn’t load your account.</h1>
      <p className="mt-3">
        Check your connection and try again. You can still browse services.
      </p>
      <button
        disabled={pending}
        onClick={() =>
          start(() => {
            router.refresh();
            reset();
          })
        }
        className="mt-6 rounded-xl bg-sky-800 px-6 py-3 text-white"
      >
        {pending ? 'Retrying…' : 'Try again'}
      </button>{' '}
      <a className="ml-4 underline" href="/explore">
        Explore services
      </a>
    </main>
  );
}
