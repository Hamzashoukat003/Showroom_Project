"use client";

import { Lock } from "lucide-react";
import { useRef, useState } from "react";
import { saveCar } from "@/app/staff/(portal)/inventory/actions";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { pkrShort } from "@/lib/format";
import { GROUPS, type Def } from "@/lib/staff/car-fields";
import { useAction } from "./use-action";

type Values = Record<string, unknown>;
const toNumber = (v: unknown) => Number(String(v ?? "").replace(/[,\s]/g, "")) || 0;

/** How a stored value is shown in its box. Prices come as "4250000.00". */
function shown(f: Def, v: unknown) {
  if (v == null) return "";
  if (f.kind === "lines") return (v as string[]).join("\n");
  return f.kind === "money" ? Number(v).toLocaleString("en-US") : String(v);
}

export function CarForm({ id, car }: { id: string | null; car: Values }) {
  const { state, pending, run } = useAction();
  const form = useRef<HTMLFormElement>(null);
  const [price, setPrice] = useState({ askingPricePkr: toNumber(car.askingPricePkr), purchasePricePkr: toNumber(car.purchasePricePkr) });
  const errors = state.errors ?? {};
  const count = Object.keys(errors).length;

  return (
    <form
      ref={form}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        run(
          () => saveCar(id, data),
          (s) => {
            const first = GROUPS.flatMap((g) => g.fields).find((f) => s.errors?.[f.name]);
            if (first) form.current?.querySelector<HTMLElement>(`[name="${first.name}"]`)?.focus();
          },
        );
      }}
      onChange={(e) => {
        const t = e.target as unknown as HTMLInputElement;
        if (t.name in price) setPrice((p) => ({ ...p, [t.name]: toNumber(t.value) }));
      }}
      className="grid items-start gap-6 lg:grid-cols-[1fr_17rem]"
    >
      <div className="space-y-6">
        {GROUPS.map((g) => (
          <fieldset key={g.id} id={g.id} className="scroll-mt-20 rounded-lg border bg-white p-5 sm:p-7">
            <legend className="sr-only">{g.title}</legend>
            <h2 className="flex items-center gap-2 text-lg font-bold">
              {g.confidential && <Lock aria-hidden className="size-4 text-gold-deep" />}
              {g.title}
            </h2>
            <p className="mt-1 mb-6 text-sm text-slate">{g.note}</p>
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {g.fields.map((f) => (
                <CarField key={f.name} f={f} value={car[f.name]} error={errors[f.name]} />
              ))}
            </div>
          </fieldset>
        ))}
      </div>

      <aside className="sticky bottom-0 -mx-4 border-t bg-white p-4 sm:mx-0 sm:rounded-lg sm:border sm:p-5 lg:top-6 lg:bottom-auto">
        <dl className="hidden space-y-2 text-sm lg:block">
          <div className="flex justify-between gap-3">
            <dt className="text-slate">Purchase price</dt>
            <dd className="font-semibold">{price.purchasePricePkr ? pkrShort(price.purchasePricePkr) : "Not entered"}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-slate">Asking price</dt>
            <dd className="font-semibold">{price.askingPricePkr ? pkrShort(price.askingPricePkr) : "Not entered"}</dd>
          </div>
          <div className="flex justify-between gap-3 border-t pt-2">
            <dt className="text-slate">Expected margin</dt>
            <dd className={price.askingPricePkr < price.purchasePricePkr ? "font-semibold text-danger" : "font-semibold"}>{price.askingPricePkr && price.purchasePricePkr ? pkrShort(price.askingPricePkr - price.purchasePricePkr) : "Not known"}</dd>
          </div>
          <p className="pb-4 text-xs text-slate">Before repairs and other expenses.</p>
        </dl>
        <Button type="submit" variant="gold" className="w-full" disabled={pending}>
          {pending ? "Saving…" : id ? "Save changes" : "Save as draft"}
        </Button>
        <p role="status" className="mt-2 text-sm font-semibold text-danger empty:hidden">
          {state.error ?? (count > 0 && (count === 1 ? "1 field needs attention" : `${count} fields need attention`))}
        </p>
      </aside>
    </form>
  );
}

function CarField({ f, value, error }: { f: Def; value: unknown; error?: string }) {
  const id = `car-${f.name}`;
  const props = { id, name: f.name, "aria-invalid": error ? true : undefined, "aria-describedby": error || f.hint ? `${id}-note` : undefined };
  const wide = f.wide ? "sm:col-span-full" : undefined;
  if (f.kind === "checks") {
    return (
      <div role="group" aria-label={f.label} className={wide}>
        <p className="text-sm font-semibold">{f.label}</p>
        <div className="mt-1 flex flex-wrap gap-x-6">
          {Object.entries(f.options!).map(([v, label]) => (
            <label key={v} className="flex min-h-11 items-center gap-2.5 text-sm">
              <input type="checkbox" name={f.name} value={v} defaultChecked={(value as string[] | null)?.includes(v)} className="size-4.5 accent-gold-deep" /> {label}
            </label>
          ))}
        </div>
      </div>
    );
  }
  return (
    <Field id={id} label={f.label} required={f.required} hint={f.hint} error={error} className={wide}>
      {f.kind === "choice" ? (
        <Select {...props} defaultValue={shown(f, value)}>
          <option value="">Not set</option>
          {Object.entries(f.options!).map(([v, label]) => (
            <option key={v} value={v}>
              {label}
            </option>
          ))}
        </Select>
      ) : f.kind === "area" || f.kind === "lines" ? (
        <Textarea {...props} defaultValue={shown(f, value)} />
      ) : (
        <Input {...props} type={f.kind === "date" ? "date" : "text"} inputMode={f.kind === "int" || f.kind === "money" ? "numeric" : undefined} autoComplete="off" defaultValue={shown(f, value)} />
      )}
    </Field>
  );
}
