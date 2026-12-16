"use client";

import { ChevronLeft, ChevronRight, Expand, X } from "lucide-react";
import Image from "next/image";
import { Dialog } from "radix-ui";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { CarPhoto } from "./car-photo";

export function Gallery({ images, name }: { images: string[]; name: string }) {
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const many = images.length > 1;
  const step = (by: number) => setIndex((i) => (i + by + images.length) % images.length);
  const alt = many ? `${name}, photo ${index + 1} of ${images.length}` : name;
  if (images.length === 0) {
    return (
      <div className="relative aspect-[3/2] overflow-hidden rounded-lg">
        <CarPhoto src={undefined} alt="" />
      </div>
    );
  }
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!many) return;
    if (e.key === "ArrowLeft") step(-1);
    if (e.key === "ArrowRight") step(1);
  };

  const arrows = many && (
    <>
      <button type="button" aria-label="Previous photo" onClick={() => step(-1)} className="absolute top-1/2 left-3 grid size-11 -translate-y-1/2 place-items-center rounded-md bg-ink/75 text-ivory hover:bg-ink">
        <ChevronLeft />
      </button>
      <button type="button" aria-label="Next photo" onClick={() => step(1)} className="absolute top-1/2 right-3 grid size-11 -translate-y-1/2 place-items-center rounded-md bg-ink/75 text-ivory hover:bg-ink">
        <ChevronRight />
      </button>
    </>
  );

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <div onKeyDown={onKeyDown}>
        <div className="relative aspect-[3/2] overflow-hidden rounded-lg bg-ink">
          <Image key={images[index]} src={images[index]} alt={alt} fill preload={index === 0} sizes="(min-width: 1024px) 55rem, 100vw" className="object-cover" />
          <Dialog.Trigger className="absolute right-3 bottom-3 inline-flex h-11 items-center gap-2 rounded-md bg-ink/75 px-4 text-sm font-semibold text-ivory hover:bg-ink">
            <Expand className="size-4" /> Full screen
          </Dialog.Trigger>
          {arrows}
        </div>
        {many && (
          <ul className="mt-3 flex gap-3 overflow-x-auto p-0.5">
            {images.map((src, i) => (
              <li key={src} className="shrink-0">
                <button
                  type="button"
                  onClick={() => setIndex(i)}
                  aria-label={`Show photo ${i + 1}`}
                  aria-current={i === index}
                  className={cn("relative block h-18 w-27 overflow-hidden rounded-md ring-2 ring-transparent", i === index ? "ring-ink" : "opacity-65 hover:opacity-100")}
                >
                  <Image src={src} alt="" fill sizes="108px" className="object-cover" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <Dialog.Portal>
        <Dialog.Content aria-describedby={undefined} onKeyDown={onKeyDown} className="on-dark fixed inset-0 z-50 flex flex-col bg-ink text-ivory">
          <div className="flex items-center justify-between px-4 py-2">
            <Dialog.Title className="text-sm font-semibold">
              {name}
              {many && `, ${index + 1} of ${images.length}`}
            </Dialog.Title>
            <Dialog.Close aria-label="Close full screen" className="grid size-11 place-items-center rounded-md hover:bg-ivory/10">
              <X />
            </Dialog.Close>
          </div>
          <div className="relative flex-1">
            <Image key={images[index]} src={images[index]} alt={alt} fill sizes="100vw" className="object-contain" />
            {arrows}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
