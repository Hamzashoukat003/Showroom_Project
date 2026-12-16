export default function Loading() {
  return (
    <div role="status" className="animate-pulse py-7 motion-reduce:animate-none">
      <span className="sr-only">Loading</span>
      <div className="h-9 w-56 rounded-md bg-slate/15" />
      <div className="mt-9 h-32 rounded-lg bg-slate/15" />
      <div className="mt-5 h-72 rounded-lg bg-slate/10" />
    </div>
  );
}
