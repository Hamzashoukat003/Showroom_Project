"use client";

import { Check, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { publishPost } from "@/app/staff/(portal)/social/actions";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { PLATFORM_NAME } from "@/lib/staff/social-fields";
import { cn } from "@/lib/utils";
import { Message } from "./auth-forms";
import { PlatformIcon } from "./platform-icon";
import { useAction } from "./use-action";

export type ComposerTarget = { id: string; mode: "api" | "manual"; available: boolean; connected: boolean; status: string; limits: { caption: number; images: number; clickableLinks: boolean }; caption: string };
type Photo = { id: string; thumb: string; full: string };

const name = (id: string) => PLATFORM_NAME[id] ?? id;
const usable = (t: ComposerTarget) => t.available && (t.mode === "manual" || t.connected);

export function SocialComposer({ car, photos, targets, showroom, min }: { car: { id: string; name: string; price: string | null }; photos: Photo[]; targets: ComposerTarget[]; showroom: string; min: string }) {
  const { state, pending, run } = useAction();
  const e = state.errors ?? {};
  const [picked, setPicked] = useState<string[]>(photos.slice(0, 5).map((p) => p.id));
  const [chosen, setChosen] = useState<string[]>(targets.filter((t) => usable(t) && t.id !== "sandbox").map((t) => t.id));
  const [captions, setCaptions] = useState<Record<string, string>>(Object.fromEntries(targets.map((t) => [t.id, t.caption])));
  const [later, setLater] = useState(false);
  const [when, setWhen] = useState("");
  const [view, setView] = useState<string | null>(null);
  const shown = chosen.includes(view ?? "") ? view! : chosen[0];
  const pics = picked.map((id) => photos.find((p) => p.id === id)!).filter(Boolean);

  const togglePhoto = (id: string) => setPicked((l) => (l.includes(id) ? l.filter((x) => x !== id) : l.length >= 10 ? l : [...l, id]));
  const togglePlatform = (id: string) => setChosen((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));

  return (
    <form
      onSubmit={(ev) => {
        ev.preventDefault();
        run(() => publishPost({ vehicleId: car.id, imageIds: picked, targets: chosen.map((id) => ({ provider: id, caption: captions[id] ?? "" })), when: later ? when : "" }));
      }}
      className="space-y-6"
      noValidate
    >
      <section className="rounded-lg border bg-white p-5 sm:p-7">
        <h2 className="text-lg font-bold">Photos</h2>
        <p className="mt-0.5 text-sm text-slate">
          {picked.length} of {photos.length} chosen, up to 10. They are posted in the order you pick them; the first is the main photo. Inspection photos are never offered.
        </p>
        {e.images && <p className="mt-2 text-sm font-medium text-danger">{e.images}</p>}
        {photos.length === 0 ? (
          <p className="mt-4 text-sm">
            This car has no listing photos.{" "}
            <Link href={`/staff/inventory/${car.id}`} className="font-semibold underline underline-offset-4">
              Add photos to the car first
            </Link>
          </p>
        ) : (
          <ul className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-6">
            {photos.map((p, i) => {
              const at = picked.indexOf(p.id);
              return (
                <li key={p.id}>
                  <button type="button" onClick={() => togglePhoto(p.id)} aria-pressed={at >= 0} aria-label={`Photo ${i + 1}${at >= 0 ? `, chosen as number ${at + 1}` : ""}`} className={cn("relative block aspect-[4/3] w-full overflow-hidden rounded-md border-2 border-transparent", at >= 0 ? "border-gold-deep" : "opacity-60 hover:opacity-100")}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.thumb} alt="" className="size-full object-cover" />
                    {at >= 0 && <span className="absolute top-1 left-1 flex size-6 items-center justify-center rounded-full bg-gold-deep text-xs font-bold text-white">{at + 1}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="rounded-lg border bg-white p-5 sm:p-7">
        <h2 className="text-lg font-bold">Where to post</h2>
        <p className="mt-0.5 text-sm text-slate">The car stays on your website whatever happens here. Each platform succeeds or fails on its own.</p>
        {e.targets && <p className="mt-2 text-sm font-medium text-danger">{e.targets}</p>}
        <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {targets.map((t) => {
            const on = chosen.includes(t.id);
            const ok = usable(t);
            return (
              <li key={t.id}>
                <button type="button" disabled={!ok} onClick={() => togglePlatform(t.id)} aria-pressed={on} className={cn("flex h-full w-full items-start gap-3 rounded-md border p-3 text-left text-sm", on ? "border-ink bg-paper" : "hover:border-ink", !ok && "cursor-not-allowed bg-paper/60")}>
                  <PlatformIcon id={t.id} className={cn(!ok && "opacity-40")} />
                  <span className="min-w-0 grow">
                    <span className="flex items-center justify-between gap-2 font-semibold">
                      {name(t.id)}
                      {on && <Check aria-hidden className="size-4 text-good" />}
                    </span>
                    <span className="block text-xs text-slate">{!t.available ? "Not set up yet" : t.mode === "manual" ? "You post it; we prepare it" : t.connected ? "Connected" : "Not connected"}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        {targets.some((t) => !usable(t)) && (
          <p className="mt-3 text-xs text-slate">
            Greyed out platforms need connecting first.{" "}
            <Link href="/staff/social" className="font-semibold underline underline-offset-4">
              See what each one needs
            </Link>
          </p>
        )}
      </section>

      {chosen.length > 0 && (
        <section className="rounded-lg border bg-white p-5 sm:p-7">
          <h2 className="text-lg font-bold">Text and preview</h2>
          <p className="mt-0.5 text-sm text-slate">Each platform gets its own text. It is written from the public listing only, never costs or private notes.</p>
          <div role="tablist" aria-label="Platform" className="mt-4 flex gap-1 overflow-x-auto border-b">
            {chosen.map((id) => (
              <button key={id} type="button" role="tab" aria-selected={id === shown} onClick={() => setView(id)} className={cn("flex h-11 shrink-0 items-center gap-2 border-b-2 border-transparent px-3 text-sm font-semibold text-slate hover:text-ink", id === shown && "border-gold-deep text-ink", e[`caption-${id}`] && "text-danger")}>
                {name(id)}
              </button>
            ))}
          </div>
          {chosen.map((id) => {
            const t = targets.find((x) => x.id === id)!;
            const text = captions[id] ?? "";
            const over = text.trim().length > t.limits.caption;
            const tags = (text.match(/#\w+/g) ?? []).length;
            const title = text.split("\n")[0];
            const tooMany = t.mode === "api" && picked.length > t.limits.images;
            return (
              <div key={id} role="tabpanel" hidden={id !== shown} className="mt-5 grid gap-6 lg:grid-cols-2">
                <div className="space-y-2">
                  <Field id={`cap-${id}`} label={`Text for ${name(id)}`} error={e[`caption-${id}`]}>
                    <Textarea id={`cap-${id}`} value={text} onChange={(ev) => setCaptions((c) => ({ ...c, [id]: ev.target.value }))} className="min-h-72 font-[inherit]" aria-invalid={Boolean(e[`caption-${id}`]) || over} aria-describedby={`cap-${id}-note`} />
                  </Field>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className={cn("text-slate", over && "font-semibold text-danger")}>
                      {text.trim().length.toLocaleString("en-US")} of {t.limits.caption.toLocaleString("en-US")} characters
                    </span>
                    <button type="button" onClick={() => setCaptions((c) => ({ ...c, [id]: t.caption }))} className="inline-flex items-center gap-1 font-semibold underline-offset-4 hover:underline">
                      <RotateCcw aria-hidden className="size-3.5" /> Start again from the suggestion
                    </button>
                  </div>
                  <ul className="space-y-1 text-xs text-slate">
                    {!t.limits.clickableLinks && /https?:\/\//.test(text) && <li>Links in {name(id)} text cannot be clicked. Put the website link in your profile instead.</li>}
                    {id === "instagram" && tags > 30 && <li className="font-semibold text-danger">Instagram allows 30 hashtags; this has {tags}.</li>}
                    {id === "olx" && title.length > 70 && <li className="font-semibold text-danger">The first line becomes the OLX title, which allows 70 characters; it has {title.length}.</li>}
                    {tooMany && <li className="font-semibold text-danger">{name(id)} takes at most {t.limits.images} photos; {picked.length} are chosen.</li>}
                  </ul>
                </div>
                <Preview id={id} text={text} pics={pics} car={car} showroom={showroom} />
              </div>
            );
          })}
        </section>
      )}

      <section className="rounded-lg border bg-white p-5 sm:p-7">
        <h2 className="text-lg font-bold">When</h2>
        <div className="mt-3 flex flex-wrap gap-5 text-sm">
          {[
            [false, "Now"],
            [true, "Later"],
          ].map(([v, l]) => (
            <label key={String(v)} className="flex items-center gap-2 font-semibold">
              <input type="radio" name="later" checked={later === v} onChange={() => setLater(v as boolean)} className="size-4 accent-ink" /> {l as string}
            </label>
          ))}
        </div>
        {later && (
          <Field id="post-when" label="Date and time (Pakistan time)" error={e.when} className="mt-4 max-w-xs">
            <Input id="post-when" type="datetime-local" value={when} min={min} onChange={(ev) => setWhen(ev.target.value)} aria-invalid={Boolean(e.when)} aria-describedby="post-when-note" />
          </Field>
        )}
      </section>

      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" variant="gold" disabled={pending || chosen.length === 0 || picked.length === 0}>
          {pending ? "Sending…" : later ? "Schedule the post" : chosen.every((id) => targets.find((t) => t.id === id)?.mode === "manual") ? "Prepare the post" : "Publish now"}
        </Button>
        <Message state={state.errors ? { error: "Check the parts marked in red." } : state} />
      </div>
    </form>
  );
}

/** Roughly how the post will look on each platform. Platforms change their layouts, so this is a guide, not a promise. */
function Preview({ id, text, pics, car, showroom }: { id: string; text: string; pics: Photo[]; car: { name: string; price: string | null }; showroom: string }) {
  const first = pics[0];
  const lines = text.split("\n");
  const frame = "overflow-hidden rounded-lg border bg-white text-sm shadow-sm";
  const head = (
    <div className="flex items-center gap-2 p-3">
      <span className="flex size-8 items-center justify-center rounded-full bg-ink text-xs font-bold text-gold">{showroom.slice(0, 1)}</span>
      <span>
        <span className="block font-semibold">{showroom}</span>
        <span className="block text-xs text-slate">Just now</span>
      </span>
    </div>
  );
  return (
    <figure aria-label={`Preview for ${PLATFORM_NAME[id] ?? id}`}>
      <figcaption className="mb-2 text-xs font-semibold tracking-wide text-slate uppercase">Preview</figcaption>
      {id === "instagram" ? (
        <div className={cn(frame, "max-w-sm")}>
          {head}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {first ? <img src={first.full} alt="" className="aspect-square w-full object-cover" /> : <div className="aspect-square bg-paper" />}
          {pics.length > 1 && (
            <p className="flex justify-center gap-1 py-2" aria-label={`${pics.length} photos`}>
              {pics.map((p, i) => (
                <span key={p.id} className={cn("size-1.5 rounded-full", i ? "bg-line" : "bg-[#0095F6]")} />
              ))}
            </p>
          )}
          <p className="line-clamp-4 px-3 pb-3 whitespace-pre-line">
            <strong>{showroom.toLowerCase().replace(/[^a-z0-9]+/g, "")}</strong> {text}
          </p>
        </div>
      ) : id === "olx" ? (
        <div className={cn(frame, "max-w-sm")}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {first ? <img src={first.full} alt="" className="aspect-[4/3] w-full object-cover" /> : <div className="aspect-[4/3] bg-paper" />}
          <div className="space-y-1 p-3">
            <p className="text-lg font-extrabold">{car.price ?? "Price on request"}</p>
            <p className="font-semibold">{lines[0] || car.name}</p>
            <p className="text-xs text-slate">{pics.length} photos</p>
            <p className="line-clamp-5 pt-2 text-xs whitespace-pre-line">{lines.slice(1).join("\n").trim()}</p>
          </div>
        </div>
      ) : (
        <div className={cn(frame, "max-w-md")}>
          {head}
          <p className="line-clamp-6 px-3 pb-3 whitespace-pre-line">{text}</p>
          <div className="grid grid-cols-3 gap-0.5">
            {pics.slice(0, 4).map((p, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={p.id} src={i ? p.thumb : p.full} alt="" className={cn("w-full object-cover", i === 0 ? "col-span-3 aspect-video" : "aspect-square")} />
            ))}
          </div>
        </div>
      )}
    </figure>
  );
}
