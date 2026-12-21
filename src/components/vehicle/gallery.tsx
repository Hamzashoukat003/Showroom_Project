"use client";

import { ChevronLeft, ChevronRight, Expand, X } from "lucide-react";
import Image from "next/image";
import { Dialog } from "radix-ui";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { CarPhoto } from "./car-photo";

const INLINE = "(min-width: 1024px) 60vw, 100vw";

export function Gallery({ images, name }: { images: string[]; name: string }) {
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  // Once the first photo is in, the rest load in the background, so changing photo never waits for the network.
  const [ready, setReady] = useState(false);
  const many = images.length > 1;
  const step = (by: number) => setIndex((i) => (i + by + images.length) % images.length);
  // Swipe on phones: a short sideways drag moves to the next or previous photo.
  const touch = useRef<number | null>(null);
  const swipe = {
    onTouchStart: (e: React.TouchEvent) => {
      touch.current = e.touches.length === 1 ? e.touches[0].clientX : null;
    },
    onTouchEnd: (e: React.TouchEvent) => {
      if (touch.current === null || !many) return;
      const dx = e.changedTouches[0].clientX - touch.current;
      touch.current = null;
      if (Math.abs(dx) > 40) step(dx < 0 ? 1 : -1);
    },
  };
  const strip = useRef<HTMLUListElement>(null);
  useEffect(() => {
    // Moves only the row of small photos. scrollIntoView would scroll the whole page as well.
    const row = strip.current;
    const item = row?.querySelector<HTMLElement>(`[data-i="${index}"]`);
    if (row && item) row.scrollTo({ left: item.offsetLeft - (row.clientWidth - item.clientWidth) / 2, behavior: "smooth" });
  }, [index]);
  const alt = many ? `${name}, photo ${index + 1} of ${images.length}` : name;
  if (images.length === 0) {
    return (
      <div className="relative aspect-[4/3] max-h-[calc(100svh-8rem)] w-full overflow-hidden rounded-lg">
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
        {/* Photos sit side by side in a strip that slides when an arrow, a thumbnail or a swipe changes the photo. The whole photo always shows: 4:3 is the shape of a phone photo, and other shapes get dark space beside them. */}
        <div
          className="relative aspect-[4/3] max-h-[calc(100svh-8rem)] w-full touch-pan-y overflow-hidden rounded-lg bg-ink"
          {...swipe}
        >
          <div className="flex h-full transition-transform duration-250 ease-out motion-reduce:transition-none" style={{ transform: `translateX(-${index * 100}%)` }}>
            {images.map((src, i) => (
              <div key={src} className="relative h-full w-full shrink-0" aria-hidden={i !== index}>
                <Image src={src} alt={i === index ? alt : ""} fill quality={90} decoding="sync" loading={i === 0 || ready ? "eager" : "lazy"} fetchPriority={i === 0 ? "high" : "low"} onLoad={i === 0 ? () => setReady(true) : undefined} sizes={INLINE} className="object-contain" />
              </div>
            ))}
          </div>
          {many && (
            <span className="absolute top-3 left-3 rounded-sm bg-ink/75 px-2 py-1 text-xs font-semibold text-ivory tabular-nums">
              {index + 1} / {images.length}
            </span>
          )}
          <Dialog.Trigger className="absolute right-3 bottom-3 inline-flex h-11 items-center gap-2 rounded-md bg-ink/75 px-4 text-sm font-semibold text-ivory hover:bg-ink">
            <Expand className="size-4" /> Full screen
          </Dialog.Trigger>
          {arrows}
        </div>
        {many && (
          <ul ref={strip} className="relative mt-3 flex gap-3 overflow-x-auto p-0.5">
            {images.map((src, i) => (
              <li key={src} data-i={i} className="shrink-0">
                <button
                  type="button"
                  onClick={() => setIndex(i)}
                  aria-label={`Show photo ${i + 1}`}
                  aria-current={i === index}
                  className={cn("relative block h-18 w-24 overflow-hidden rounded-md ring-2 ring-transparent", i === index ? "ring-gold-deep" : "hover:ring-slate/50")}
                >
                  <Image src={src} alt="" fill sizes="10rem" className="bg-ink object-contain" />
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
          <div className="relative flex-1 touch-pan-y overflow-hidden" {...swipe}>
            <div className="flex h-full transition-transform duration-250 ease-out motion-reduce:transition-none" style={{ transform: `translateX(-${index * 100}%)` }}>
              {images.map((src, i) => (
                <div key={src} className="relative h-full w-full shrink-0" aria-hidden={i !== index}>
                  {/* The copy already on the page shows at once; the full-width copy loads over it. */}
                  <Image src={src} alt="" fill quality={90} decoding="sync" loading="eager" sizes={INLINE} className="object-contain" />
                  <Image src={src} alt={i === index ? alt : ""} fill quality={90} loading={Math.abs(i - index) <= 1 ? "eager" : "lazy"} sizes="100vw" className="object-contain" />
                </div>
              ))}
            </div>
            {arrows}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
