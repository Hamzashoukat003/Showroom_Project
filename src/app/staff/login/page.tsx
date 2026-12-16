import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthCard } from "@/components/admin/auth-card";
import { LoginForm } from "@/components/admin/auth-forms";
import { isLive } from "@/lib/data/showroom-api";
import { authReady } from "@/lib/staff/auth-provider";

export const metadata: Metadata = { title: "Staff sign in" };

const WHY: Record<string, string> = {
  ended: "Your session has ended. Please sign in again.",
  "no-access": "This account no longer has access to this showroom.",
};

type Props = { searchParams: Promise<{ next?: string | string[]; why?: string | string[] }> };

export default function LoginPage({ searchParams }: Props) {
  return (
    <AuthCard title="Staff sign in" intro="For showroom staff. Ask the owner if you need an account.">
      {/* The placeholder is blank, not a copy of the form: swapping that in would wipe what someone already typed. */}
      {isLive && authReady ? (
        <Suspense fallback={<div className="h-72" />}>
          <Form searchParams={searchParams} />
        </Suspense>
      ) : (
        <p className="rounded-md bg-warn-soft px-3 py-2.5 text-sm font-medium text-gold-deep">The staff area is not connected yet. This site needs the showroom system and Supabase sign-in settings described in the README.</p>
      )}
    </AuthCard>
  );
}

async function Form({ searchParams }: Props) {
  const { next, why } = await searchParams;
  const reason = WHY[String(why ?? "")];
  return (
    <>
      {reason && <p className="mb-4 rounded-md bg-warn-soft px-3 py-2.5 text-sm font-medium text-gold-deep">{reason}</p>}
      <LoginForm next={String(next ?? "")} />
    </>
  );
}
