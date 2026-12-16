"use client";

import { X } from "lucide-react";
import { Dialog } from "radix-ui";
import { cn } from "@/lib/utils";

export const Sheet = Dialog.Root;
export const SheetTrigger = Dialog.Trigger;
export const SheetClose = Dialog.Close;

/** Panel that slides in from the right. Used for mobile navigation and mobile filters. */
export function SheetContent({ title, dark, className, children }: { title: string; dark?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/60" />
      <Dialog.Content
        aria-describedby={undefined}
        className={cn("sheet-in fixed inset-y-0 right-0 z-50 flex w-[min(24rem,90vw)] flex-col overscroll-contain shadow-2xl", dark ? "on-dark bg-ink text-ivory" : "bg-paper", className)}
      >
        <div className={cn("flex items-center justify-between border-b px-5 py-3", dark && "border-ivory/15")}>
          <Dialog.Title className="text-lg font-bold">{title}</Dialog.Title>
          <Dialog.Close aria-label="Close" className="-mr-2 grid size-11 place-items-center rounded-md hover:bg-current/10">
            <X className="size-5" />
          </Dialog.Close>
        </div>
        {children}
      </Dialog.Content>
    </Dialog.Portal>
  );
}
