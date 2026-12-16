import type { Metadata } from "next";

export const metadata: Metadata = { title: "Staff", robots: { index: false, follow: false }, referrer: "same-origin" };

export default function StaffLayout({ children }: { children: React.ReactNode }) {
  return children;
}
