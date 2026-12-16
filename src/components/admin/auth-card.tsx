import Link from "next/link";
import { Brand } from "@/components/brand";
import { getSite } from "@/lib/site";

export async function AuthCard({ title, intro, children }: { title: string; intro?: string; children: React.ReactNode }) {
  const site = await getSite();
  return (
    <main className="on-dark flex flex-1 flex-col items-center justify-center bg-ink px-4 py-12">
      <Link href="/" className="text-2xl font-extrabold tracking-[-0.04em] text-ivory">
        <Brand name={site.name} logo={site.logo} />
      </Link>
      <div className="mt-8 w-full max-w-md rounded-lg bg-white p-6 text-ink sm:p-8">
        <h1 className="text-2xl font-extrabold">{title}</h1>
        {intro && <p className="mt-1 text-sm text-ink-3">{intro}</p>}
        <div className="mt-6">{children}</div>
      </div>
    </main>
  );
}
