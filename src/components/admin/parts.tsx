import Link from "next/link";
import { cn } from "@/lib/utils";

export function AdminHeading({ title, children, action }: { title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 py-7">
      <div>
        <h1 className="text-2xl font-extrabold sm:text-3xl">{title}</h1>
        {children && <p className="mt-1 max-w-2xl text-sm text-ink-3">{children}</p>}
      </div>
      {action}
    </div>
  );
}

export function Headline({ label, value, note, accent }: { label: string; value: string; note: string; accent?: boolean }) {
  return (
    <div className="bg-ink p-5 sm:p-6">
      <p className="text-sm text-mist">{label}</p>
      <p className={cn("mt-1 text-2xl font-extrabold tracking-tight xl:text-3xl", accent && "text-gold")}>{value}</p>
      <p className="mt-1 text-sm text-mist">{note}</p>
    </div>
  );
}

/** Goes inside a <dl>. */
export function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="bg-white p-4">
      <dt className="text-sm text-slate">{label}</dt>
      <dd className="mt-1 text-lg font-extrabold">{value}</dd>
      <dd className="text-xs text-slate">{note}</dd>
    </div>
  );
}

export function Panel({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="min-w-0 rounded-lg border bg-white p-5">
      <h2 className="text-base font-bold">{title}</h2>
      {note && <p className="mt-0.5 text-sm text-slate">{note}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** Previous and next page links under a list. Nothing when everything fits on one page. */
export function Pager({ page, pages, href }: { page: number; pages: number; href: (page: number) => string }) {
  if (pages <= 1) return null;
  return (
    <nav aria-label="Pages" className="mt-5 flex items-center justify-center gap-4 text-sm">
      {page > 1 && (
        <Link href={href(page - 1)} className="inline-flex h-11 items-center rounded-md border border-slate/50 px-5 font-semibold hover:border-ink">
          Previous
        </Link>
      )}
      Page {page} of {pages}
      {page < pages && (
        <Link href={href(page + 1)} className="inline-flex h-11 items-center rounded-md border border-slate/50 px-5 font-semibold hover:border-ink">
          Next
        </Link>
      )}
    </nav>
  );
}
