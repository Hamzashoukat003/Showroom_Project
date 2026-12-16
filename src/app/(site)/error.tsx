"use client";

import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="shell py-24">
      <h1 className="text-4xl font-extrabold">This page did not load</h1>
      <p className="mt-3 max-w-md text-ink-3">Something went wrong on our side. Try again, and if it keeps happening please contact the showroom.</p>
      <Button className="mt-6" onClick={reset}>Try again</Button>
    </div>
  );
}
