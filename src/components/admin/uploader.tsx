"use client";

import { ImagePlus } from "lucide-react";
import { useRef, useState } from "react";
import { addPhoto } from "@/app/staff/(portal)/inventory/actions";
import { Field, Select } from "@/components/ui/field";
import { MAX_FILE } from "@/lib/staff/car-fields";
import { cn } from "@/lib/utils";

const LONGEST = 2048;
/** Files this small go up exactly as they are. */
const KEEP = 3.5 * 1024 * 1024;

/** Shrinks a phone photo before sending, which makes uploads quick on mobile data. The server re-encodes it anyway. */
async function shrink(file: File) {
  try {
    const bitmap = await createImageBitmap(file);
    if (Math.max(bitmap.width, bitmap.height) <= LONGEST && file.size <= KEEP) return file;
    const scale = Math.min(1, LONGEST / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.92));
    return blob && blob.size < file.size ? new File([blob], "photo.jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file; // Not readable here. The server decides.
  }
}

type Props = { carId: string; label: string; choices: Record<string, string>; /** Which field the choice fills */ field: "kind" | "panel" };

/** Drop or choose many photos. They are sent one by one, and a failed one does not stop the rest. */
export function PhotoUploader({ carId, label, choices, field }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [choice, setChoice] = useState(Object.keys(choices)[0]);
  const [progress, setProgress] = useState<{ done: number; of: number } | null>(null);
  const [failed, setFailed] = useState<string[]>([]);
  const [over, setOver] = useState(false);

  async function send(list: FileList | null) {
    const files = [...(list ?? [])];
    if (!files.length || progress) return;
    setFailed([]);
    const bad: string[] = [];
    for (const [i, original] of files.entries()) {
      setProgress({ done: i, of: files.length });
      const file = await shrink(original);
      let error: string | undefined = file.size > MAX_FILE ? "over 4 MB" : undefined;
      if (!error) {
        const form = new FormData();
        form.set("kind", field === "panel" ? "inspection" : choice);
        if (field === "panel") form.set("panel", choice);
        form.set("file", file);
        error = await addPhoto(carId, form).then(
          (s) => s.error,
          () => "not sent, check your connection",
        );
      }
      if (error) bad.push(`${original.name}: ${error}`);
    }
    setProgress(null);
    setFailed(bad);
    if (input.current) input.current.value = "";
  }

  const id = `photos-${field}`;
  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-[14rem_1fr]">
        <Field id={id} label={label}>
          <Select id={id} value={choice} onChange={(e) => setChoice(e.target.value)}>
            {Object.entries(choices).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </Select>
        </Field>
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            void send(e.dataTransfer.files);
          }}
          className={cn("flex min-h-18 cursor-pointer items-center justify-center gap-3 rounded-md border border-dashed border-slate/60 px-4 py-3 text-center text-sm font-semibold hover:border-ink has-focus-visible:outline-2 has-focus-visible:outline-gold-deep", over && "border-ink bg-ivory/50", progress && "pointer-events-none opacity-60")}
        >
          <ImagePlus aria-hidden className="size-5 text-gold-deep" />
          {progress ? `Uploading ${progress.done + 1} of ${progress.of}…` : "Choose photos, or drop them here"}
          <input ref={input} type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={progress !== null} onChange={(e) => void send(e.target.files)} className="sr-only" />
        </label>
      </div>
      <div role="status" className="mt-3 text-sm font-medium text-danger empty:hidden">
        {failed.map((f) => (
          <p key={f}>{f}</p>
        ))}
      </div>
    </div>
  );
}
