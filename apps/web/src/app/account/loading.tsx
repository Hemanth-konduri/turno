export default function Loading() {
  return (
    <main
      role="status"
      className="mx-auto w-[90%] max-w-[1360px] space-y-8 py-10 motion-safe:animate-pulse"
    >
      <span className="sr-only">Loading your account</span>
      <div className="h-10 w-36 rounded-xl bg-sky-100" />
      <div className="h-80 rounded-3xl bg-sky-100" />
      <div className="grid grid-cols-5 gap-3">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-20 rounded-xl bg-slate-100" />
        ))}
      </div>
    </main>
  );
}
