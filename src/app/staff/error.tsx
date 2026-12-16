"use client";

import { Button } from "@/components/ui/button";

export default function StaffError({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto max-w-lg px-4 py-24">
      <h1 className="text-2xl font-extrabold">The staff area cannot load right now</h1>
      <p className="mt-2 text-sm text-ink-3">The showroom system did not answer. You are still signed in, and nothing was lost. Try again in a moment.</p>
      <Button variant="ink" className="mt-6" onClick={() => reset()}>
        Try again
      </Button>
    </main>
  );
}
