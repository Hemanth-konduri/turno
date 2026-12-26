'use client';
export default function ErrorPage() {
  return (
    <main role="alert" className="mx-auto max-w-lg p-12">
      <h1 className="text-2xl font-bold">Admin dashboard unavailable</h1>
      <p className="my-5">Check your connection or sign in again.</p>
      <button
        className="rounded-full bg-black px-5 py-3 text-white"
        onClick={() => location.reload()}
      >
        Retry
      </button>{' '}
      <a href="/admin">Sign in</a>
    </main>
  );
}
