export default function Loading() {
  return (
    <main className="mx-auto max-w-7xl space-y-6 p-8" role="status">
      Loading business workspace…
      <div className="h-64 rounded-3xl bg-neutral-100 motion-safe:animate-pulse" />
      <div className="h-96 rounded-3xl bg-neutral-100 motion-safe:animate-pulse" />
    </main>
  );
}
