"use client";

import { ArrowLeft, ArrowRight, FileText, Star, Trash2 } from "lucide-react";
import Image from "next/image";
import { useRef } from "react";
import { addDocument, changePhoto, deleteDocument, orderPhotos } from "@/app/staff/(portal)/inventory/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { DOCUMENT_KINDS, MAX_FILE, PHOTO_KINDS } from "@/lib/staff/car-fields";
import { Message } from "./auth-forms";
import { PhotoUploader } from "./uploader";
import { useAction } from "./use-action";

export type Photo = { id: string; src: string | null; kind: string; isCover: boolean };

export function CarPhotos({ carId, photos, canEdit }: { carId: string; photos: Photo[]; canEdit: boolean }) {
  const { state, pending, run } = useAction();
  const move = (from: number, to: number) => {
    const ids = photos.map((p) => p.id);
    ids.splice(to, 0, ids.splice(from, 1)[0]);
    run(() => orderPhotos(carId, ids));
  };
  return (
    <div className="space-y-5">
      {canEdit && <PhotoUploader carId={carId} field="kind" label="These photos show" choices={PHOTO_KINDS} />}
      <Message state={state} />
      {photos.length === 0 ? (
        <p className="text-sm text-slate">No photos yet. A car needs at least one before it can be published.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {photos.map((p, i) => (
            <li key={p.id} className="overflow-hidden rounded-md border">
              <div className="relative aspect-[4/3] bg-ivory">
                {p.src && <Image src={p.src} alt={`Photo ${i + 1}, ${PHOTO_KINDS[p.kind]?.toLowerCase() ?? p.kind}`} fill sizes="(min-width: 1280px) 20vw, 45vw" className="object-contain" />}
                {p.isCover && (
                  <Badge tone="gold" className="absolute top-2 left-2">
                    Cover
                  </Badge>
                )}
              </div>
              <div className="flex items-center justify-between gap-1 px-2 text-sm">
                <span className="truncate text-slate">{PHOTO_KINDS[p.kind] ?? p.kind}</span>
              </div>
              {canEdit && (
                <div className="flex">
                  <Tool label={`Move photo ${i + 1} earlier`} disabled={pending || i === 0} onClick={() => move(i, i - 1)} icon={<ArrowLeft />} />
                  <Tool label={`Move photo ${i + 1} later`} disabled={pending || i === photos.length - 1} onClick={() => move(i, i + 1)} icon={<ArrowRight />} />
                  <Tool label={`Make photo ${i + 1} the cover`} disabled={pending || p.isCover} onClick={() => run(() => changePhoto(carId, p.id, "cover"))} icon={<Star />} />
                  <Tool label={`Delete photo ${i + 1}`} disabled={pending} onClick={() => window.confirm("Delete this photo? This cannot be undone.") && run(() => changePhoto(carId, p.id, "delete"))} icon={<Trash2 />} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const Tool = ({ label, icon, ...props }: { label: string; icon: React.ReactNode } & React.ComponentProps<"button">) => (
  <button type="button" aria-label={label} title={label} className="grid h-11 flex-1 place-items-center text-ink-3 hover:bg-ivory hover:text-ink disabled:opacity-30 [&_svg]:size-4" {...props}>
    {icon}
  </button>
);

export function CarDocuments({ carId, documents, canEdit }: { carId: string; documents: { id: string; kind: string; fileName: string; size: string; added: string }[]; canEdit: boolean }) {
  const { state, setState, pending, run } = useAction();
  const form = useRef<HTMLFormElement>(null);
  return (
    <div className="space-y-4">
      {documents.length === 0 ? (
        <p className="text-sm text-slate">No documents yet.</p>
      ) : (
        <ul className="divide-y border-y">
          {documents.map((d) => (
            <li key={d.id} className="flex items-center gap-3 py-2">
              <FileText aria-hidden className="size-5 shrink-0 text-slate" />
              <div className="min-w-0 grow text-sm">
                {/* A plain link: a prefetch would open the document and record a view. */}
                <a href={`/staff/inventory/${carId}/documents/${d.id}`} target="_blank" rel="noreferrer" className="block truncate font-semibold underline underline-offset-4">
                  {DOCUMENT_KINDS[d.kind] ?? d.kind}
                </a>
                <p className="truncate text-slate">
                  {d.fileName}, {d.size}, added {d.added}
                </p>
              </div>
              {canEdit && (
                <button type="button" aria-label={`Delete ${d.fileName}`} disabled={pending} onClick={() => window.confirm(`Delete ${d.fileName}? This cannot be undone.`) && run(() => deleteDocument(carId, d.id))} className="grid size-11 shrink-0 place-items-center text-ink-3 hover:text-danger disabled:opacity-30">
                  <Trash2 className="size-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <Message state={state} />
      {canEdit && (
        <form
          ref={form}
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            if ((data.get("file") as File).size > MAX_FILE) return setState({ error: "This file is over 4 MB. Scan it at a lower quality." });
            run(
              () => addDocument(carId, data),
              (s) => s.error || form.current?.reset(),
            );
          }}
          className="space-y-4"
        >
          <Field id="doc-kind" label="Document">
            <Select id="doc-kind" name="kind">
              {Object.entries(DOCUMENT_KINDS).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </Select>
          </Field>
          <Field id="doc-file" label="PDF or photo, up to 4 MB">
            <Input id="doc-file" name="file" type="file" required accept="application/pdf,image/jpeg,image/png,image/webp" className="pt-2.5" />
          </Field>
          <Button type="submit" disabled={pending}>
            {pending ? "Working…" : "Add"}
          </Button>
        </form>
      )}
    </div>
  );
}
