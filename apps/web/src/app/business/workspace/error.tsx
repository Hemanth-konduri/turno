'use client';
export default function WorkspaceError() {
  return (
    <main role="alert" className="mx-auto max-w-lg p-12">
      <h1 className="text-2xl font-bold">Workspace unavailable</h1>
      <p className="my-5">Check your connection or sign in again.</p>
      <button
        className="rounded-full bg-black px-5 py-3 text-white"
        onClick={() => location.reload()}
      >
        Retry
      </button>{' '}
      <a href="/business/login">Sign in</a>
    </main>
  );
}
