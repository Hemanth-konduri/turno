export default function Missing() {
  return (
    <main className="mx-auto max-w-lg px-6 py-28 text-sky-950">
      <h1 className="text-4xl font-bold">Queue pass unavailable</h1>
      <p className="my-5">
        This pass may have expired. Check the private link or recover your pass
        with your phone number.
      </p>
      <a className="underline" href="/queue">
        Find a pass
      </a>
    </main>
  );
}
