import { ArrowLeft } from "lucide-react";
import Link from "next/link";

/** Sits above the page heading. */
export const BackLink = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <Link href={href} className="-mb-6 inline-flex min-h-11 items-center gap-2 pt-4 text-sm font-semibold text-gold-deep underline underline-offset-4">
    <ArrowLeft aria-hidden className="size-4" /> {children}
  </Link>
);
