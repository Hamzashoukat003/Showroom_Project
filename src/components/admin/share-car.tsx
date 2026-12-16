"use client";

import { Check, Copy, ExternalLink, Share2, X } from "lucide-react";
import { Dialog } from "radix-ui";
import Link from "next/link";
import { useState } from "react";
import { WhatsAppIcon } from "@/components/site/whatsapp-icon";
import { Button } from "@/components/ui/button";
import { MANUAL_POST_URL } from "@/lib/staff/social-fields";
import { PlatformIcon } from "./platform-icon";

/*
 * Shown when a car is published: staff pick where else to post it. Every platform opens in a new tab on the
 * platform's own site, where staff sign in with their own account and press Post themselves. This site never
 * sees or keeps anyone's Facebook, Instagram or OLX password, and posts nothing on its own from here.
 */

type Platform = "facebook" | "instagram" | "whatsapp" | "olx";
export type ShareTexts = Record<Platform, string>;

const STEPS: Record<Platform, { name: string; how: string; button: string }> = {
  facebook: {
    name: "Facebook",
    how: "Opens Facebook with the car's photo and details from the website. Sign in if Facebook asks, paste the copied text, then press Post.",
    button: "Copy text and open Facebook",
  },
  instagram: {
    name: "Instagram",
    how: "On a phone, choose Instagram from the share menu. On a computer the main photo downloads; open Instagram, create a post with it and paste the copied text.",
    button: "Copy text and share photo",
  },
  whatsapp: {
    name: "WhatsApp",
    how: "Opens WhatsApp with the car's details and link written for you. Choose a chat, group or your status and press Send.",
    button: "Open WhatsApp",
  },
  olx: {
    name: "OLX Pakistan",
    how: "Opens OLX's Post an ad page. Sign in there, add the photos, and paste the copied text: its first line is the ad title.",
    button: "Copy text and open OLX",
  },
};

const ORDER: Platform[] = ["facebook", "instagram", "whatsapp", "olx"];

function Mark({ id }: { id: Platform }) {
  if (id !== "whatsapp") return <PlatformIcon id={id} />;
  return (
    <span aria-hidden className="inline-flex size-9 shrink-0 items-center justify-center rounded-md bg-[#1FA855] text-white [print-color-adjust:exact]">
      <WhatsAppIcon className="size-5" />
    </span>
  );
}

export function ShareCar({ carId, name, link, photo, texts, startOpen }: { carId: string; name: string; link: string; photo: string | null; texts: ShareTexts; startOpen?: boolean }) {
  const [open, setOpen] = useState(Boolean(startOpen));
  const [chosen, setChosen] = useState<Platform[]>(["facebook", "instagram", "olx"]);
  const [done, setDone] = useState<Platform[]>([]);
  const [note, setNote] = useState("");

  const finish = (id: Platform, msg = "") => {
    setDone((l) => (l.includes(id) ? l : [...l, id]));
    setNote(msg);
  };
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  };
  const copied = (ok: boolean, where: string) => (ok ? `The text is copied. Paste it into ${where}.` : `Copying was blocked by the browser. Open "See the text" below and copy it by hand.`);

  const href: Record<Exclude<Platform, "instagram">, string> = {
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}`,
    whatsapp: `https://wa.me/?text=${encodeURIComponent(texts.whatsapp.includes(link) ? texts.whatsapp : `${texts.whatsapp}\n\n${link}`)}`,
    olx: MANUAL_POST_URL.olx,
  };

  // The photo goes through this site's own image service, so the page asks nothing of the media server.
  const instagram = async () => {
    const ok = await copy(texts.instagram);
    let file: File | null = null;
    if (photo) {
      try {
        const res = await fetch(`/_next/image?url=${encodeURIComponent(photo)}&w=1920&q=75`, { headers: { accept: "image/jpeg,image/png" } });
        if (res.ok) {
          const blob = await res.blob();
          file = new File([blob], `${name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.${blob.type === "image/png" ? "png" : "jpg"}`, { type: blob.type || "image/jpeg" });
        }
      } catch {
        file = null;
      }
    }
    const phone = typeof navigator.canShare === "function" && window.matchMedia("(pointer: coarse)").matches;
    if (file && phone && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], text: texts.instagram });
        return finish("instagram", copied(ok, "the Instagram caption"));
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    if (file) {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(file);
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    }
    window.open("https://www.instagram.com/", "_blank", "noopener,noreferrer");
    finish("instagram", `${file ? "The main photo is downloaded. " : "The photo could not be fetched; use one from the car's photos. "}${copied(ok, "the caption")}`);
  };

  const toggle = (id: Platform) => setChosen((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  const shown = ORDER.filter((id) => chosen.includes(id));

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <Button variant="outline">
          <Share2 className="size-4" aria-hidden />
          Share this car
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/60" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 flex max-h-[min(44rem,92svh)] w-[min(36rem,94vw)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-lg bg-paper shadow-2xl">
          <div className="flex items-start justify-between gap-3 border-b px-5 py-4">
            <div>
              <Dialog.Title className="text-lg font-bold">{startOpen ? "Published. Share it as well?" : "Share this car"}</Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-slate">{name} is on your website. Pick where else to post it.</Dialog.Description>
            </div>
            <Dialog.Close aria-label="Close" className="-mt-1 -mr-2 grid size-11 shrink-0 place-items-center rounded-md hover:bg-current/10">
              <X className="size-5" />
            </Dialog.Close>
          </div>

          <div className="overflow-y-auto overscroll-contain px-5 py-4">
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">Post on</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {ORDER.map((id) => (
                  <label key={id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md border px-3 py-2 has-checked:border-ink has-checked:bg-ivory/60">
                    <input type="checkbox" className="size-4 accent-ink" checked={chosen.includes(id)} onChange={() => toggle(id)} />
                    <Mark id={id} />
                    <span className="text-sm font-semibold">{STEPS[id].name}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <p className="mt-4 rounded-md bg-ivory/60 px-3 py-2 text-sm">
              Each one opens in a new tab on that platform&apos;s own website. Sign in there with your own account. This system never asks for or keeps your Facebook, Instagram or OLX password.
            </p>

            {shown.length > 0 && (
              <ol className="mt-4 space-y-3">
                {shown.map((id, i) => (
                  <li key={id} className="rounded-md border p-3">
                    <div className="flex items-center gap-3">
                      <Mark id={id} />
                      <p className="grow font-semibold">
                        {i + 1}. {STEPS[id].name}
                      </p>
                      {done.includes(id) && (
                        <span className="inline-flex items-center gap-1 text-sm font-semibold text-good">
                          <Check className="size-4" aria-hidden /> Opened
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-sm text-slate">{STEPS[id].how}</p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {id === "instagram" ? (
                        <Button size="sm" variant="ink" onClick={instagram}>
                          {STEPS[id].button}
                        </Button>
                      ) : (
                        <Button asChild size="sm" variant="ink">
                          <a
                            href={href[id]}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={async () => {
                              if (id === "whatsapp") return finish(id);
                              finish(id, copied(await copy(texts[id]), id === "olx" ? "the OLX ad description" : "the Facebook post"));
                            }}
                          >
                            {STEPS[id].button}
                            <ExternalLink className="size-4" aria-hidden />
                          </a>
                        </Button>
                      )}
                      {id !== "whatsapp" && (
                        <Button size="sm" variant="ghost" onClick={async () => finish(id, copied(await copy(texts[id]), STEPS[id].name))}>
                          <Copy className="size-4" aria-hidden /> Copy text only
                        </Button>
                      )}
                    </div>
                    <details className="mt-2 text-sm">
                      <summary className="cursor-pointer text-slate">See the text</summary>
                      <p className="mt-2 rounded-md bg-ivory/60 p-3 whitespace-pre-line select-all">{texts[id]}</p>
                    </details>
                    {id === "olx" && done.includes("olx") && (
                      <p className="mt-2 text-sm">
                        When the ad is live,{" "}
                        <Link href={`/staff/social/new?car=${carId}`} className="font-semibold underline">
                          record its OLX address
                        </Link>{" "}
                        so the team can see it.
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            )}
            <p role="status" className="mt-3 min-h-5 text-sm font-semibold">
              {note}
            </p>
          </div>

          <div className="flex justify-end border-t px-5 py-3">
            <Dialog.Close asChild>
              <Button variant="outline">Done</Button>
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
