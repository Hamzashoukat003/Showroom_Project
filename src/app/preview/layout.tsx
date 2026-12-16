import type { Metadata } from "next";

export const metadata: Metadata = { title: "Design system", robots: { index: false, follow: false } };

/** Internal reference. Switched off in production builds unless ENABLE_ADMIN_PREVIEW=1. */
export default function PreviewLayout({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto w-full max-w-[90rem] bg-paper px-4 pb-16 sm:px-8">{children}</main>;
}
