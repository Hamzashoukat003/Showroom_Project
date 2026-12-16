"use client";

import { LogOut } from "lucide-react";
import { logout } from "@/app/staff/actions";

/** Ends with a full page load. Next.js keeps visited pages in memory, and the next person must not find them there. */
export function SignOut() {
  return (
    <form
      action={async () => {
        await logout();
        window.location.replace("/staff/login");
      }}
    >
      <button className="inline-flex h-11 items-center gap-2 hover:text-gold">
        <LogOut aria-hidden className="size-4" /> Sign out
      </button>
    </form>
  );
}
