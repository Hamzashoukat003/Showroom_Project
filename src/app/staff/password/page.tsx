import type { Metadata } from "next";
import { AuthCard } from "@/components/admin/auth-card";
import { PasswordForm } from "@/components/admin/auth-forms";

export const metadata: Metadata = { title: "Choose a password" };

/** Reached from an emailed link. src/proxy.ts asks for a session, and Supabase checks it again on saving. */
export default function PasswordPage() {
  return (
    <AuthCard title="Choose a password">
      <PasswordForm />
    </AuthCard>
  );
}
