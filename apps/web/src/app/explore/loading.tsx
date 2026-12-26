export default function Loading() {
  return (
    <main
      role="status"
      className="mx-auto w-[90%] max-w-[1360px] space-y-7 py-10 motion-safe:animate-pulse"
    >
      <span className="sr-only">Loading explore services</span>
      <div className="h-11 w-36 rounded-xl bg-sky-100" />
      <div className="h-60 rounded-3xl bg-sky-100" />
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-40 rounded-2xl bg-slate-100" />
        ))}
      </div>
    </main>
  );
}
