"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { deleteCar, setStatus } from "@/app/staff/(portal)/inventory/actions";
import { Button } from "@/components/ui/button";
import type { CarStatus } from "@/lib/staff/car-fields";
import { Message } from "./auth-forms";
import { useAction } from "./use-action";

type Step = { to: CarStatus | "delete"; label: string; ask?: string; main?: boolean };

/** What can be done from each status. "Sold" is missing on purpose: it comes from recording the sale. */
const STEPS: Record<CarStatus, Step[]> = {
  draft: [
    { to: "available", label: "Publish", main: true, ask: "This car will appear on the website straight away." },
    { to: "archived", label: "Archive", ask: "The car moves out of your stock. You can bring it back later." },
    { to: "delete", label: "Delete", ask: "The car, its photos, documents and inspections will be deleted for good." },
  ],
  available: [
    { to: "reserved", label: "Mark as reserved", main: true, ask: "The website will show that another buyer has reserved this car." },
    { to: "draft", label: "Take off the website", ask: "Buyers will no longer see this car. It goes back to draft." },
    { to: "archived", label: "Archive", ask: "The car comes off the website and out of your stock." },
  ],
  reserved: [
    { to: "available", label: "Back to available", main: true, ask: "The reserved notice will be removed from the website." },
    { to: "archived", label: "Archive", ask: "The car comes off the website and out of your stock." },
  ],
  sold: [{ to: "archived", label: "Archive", ask: "The sale, inspection and purchase records are kept." }],
  archived: [{ to: "draft", label: "Bring back as a draft", main: true, ask: "The car returns to your stock. It is not published." }],
};

export function CarStatusActions({ carId, status, ready, canPublish, canDelete, canShare }: { carId: string; status: CarStatus; ready: boolean; canPublish: boolean; canDelete: boolean; canShare?: boolean }) {
  const router = useRouter();
  const { state, pending, run } = useAction();
  const [asking, setAsking] = useState<Step | null>(null);
  const steps = STEPS[status].filter((s) => (s.to === "delete" ? canDelete : s.label !== "Publish" || (canPublish && ready)));
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {steps.map((s) => (
          <Button key={s.label} variant={s.main ? "gold" : "outline"} aria-expanded={asking === s} onClick={() => setAsking(asking === s ? null : s)}>
            {s.label}
          </Button>
        ))}
      </div>
      {asking && (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-md bg-ivory/60 px-4 py-3 text-sm">
          <p className="grow">{asking.ask}</p>
          <Button
            size="sm"
            variant={asking.to === "delete" ? "danger" : "ink"}
            disabled={pending}
            onClick={() =>
              run(
                () => (asking.to === "delete" ? deleteCar(carId) : setStatus(carId, asking.to)),
                (s) => {
                  setAsking(null);
                  // Straight after publishing, ask where else to post the car.
                  if (!s.error && status === "draft" && asking.to === "available" && canShare) router.replace(`/staff/inventory/${carId}?shared=1`, { scroll: false });
                },
              )
            }
          >
            {pending ? "Please wait…" : `Yes, ${asking.label.charAt(0).toLowerCase()}${asking.label.slice(1)}`}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setAsking(null)}>
            Cancel
          </Button>
        </div>
      )}
      {state.error && (
        <div className="mt-3">
          <Message state={state} />
        </div>
      )}
    </div>
  );
}
