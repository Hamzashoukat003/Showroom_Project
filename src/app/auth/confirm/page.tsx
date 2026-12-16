import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthCard } from "@/components/admin/auth-card";
import { ConfirmForm } from "@/components/admin/auth-forms";

// The address holds a one-time token, so it is never sent to another site as a referrer. ("no-referrer" would also blank the
// Origin header and make Next.js refuse forms sent before the page script loads.)
export const metadata: Metadata = { title: "Choose a password", robots: { index: false, follow: false }, referrer: "same-origin" };

type Props = { searchParams: Promise<{ type?: string | string[]; token_hash?: string | string[] }> };

/** Where Supabase invitation and password emails lead. */
export default function ConfirmPage({ searchParams }: Props) {
  return (
    <AuthCard title="Choose your password" intro="Continue to set the password for your staff account.">
      <Suspense>
        <Form searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}

async function Form({ searchParams }: Props) {
  const { type, token_hash } = await searchParams;
  return <ConfirmForm type={String(type ?? "")} tokenHash={String(token_hash ?? "")} />;
}
