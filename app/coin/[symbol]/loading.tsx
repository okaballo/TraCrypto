export default function Loading() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8" aria-busy="true">
      <div className="h-14 w-48 animate-pulse rounded bg-neutral-900" />
      <div className="h-[520px] animate-pulse rounded-xl bg-neutral-900" />
    </main>
  );
}
