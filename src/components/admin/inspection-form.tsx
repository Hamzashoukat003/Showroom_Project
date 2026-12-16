"use client";

import { useState } from "react";
import { discardInspection, saveInspection, startInspection } from "@/app/staff/(portal)/inventory/actions";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { PanelMap } from "@/components/vehicle/panel-map";
import { CHECK, CHECK_ITEMS, STORED_PANELS, toInspection } from "@/lib/inspection";
import { CONDITION_CODES } from "@/lib/staff/car-fields";
import { Message } from "./auth-forms";
import { useAction } from "./use-action";

type Entry = { value: string; notes: string | null };
type Entries = Record<string, Entry>;
const RESULTS = { ...CHECK, not_inspected: "Not inspected" };
const values = (e: Entries) => Object.fromEntries(Object.entries(e).map(([k, v]) => [k, v.value]));

export function StartInspection({ carId, again }: { carId: string; again: boolean }) {
  const { state, pending, run } = useAction();
  return (
    <div className="space-y-3">
      <Button variant="gold" disabled={pending} onClick={() => run(() => startInspection(carId))}>
        {pending ? "Starting…" : again ? "Inspect again" : "Start inspection"}
      </Button>
      <Message state={state} />
    </div>
  );
}

export function InspectionForm({ carId, draft }: { carId: string; draft: { panels: Entries; checks: Entries; notes: string | null; publicSummary: string | null } }) {
  const { state, setState, pending, run } = useAction();
  const [panels, setPanels] = useState(draft.panels);
  const [checks, setChecks] = useState(draft.checks);
  const [notes, setNotes] = useState(draft.notes ?? "");
  const [summary, setSummary] = useState(draft.publicSummary ?? "");
  const [asking, setAsking] = useState<"approve" | "discard" | null>(null);

  const all = [...Object.values(panels), ...Object.values(checks)];
  const left = all.filter((e) => e.value === "not_inspected").length;
  const save = (approve: boolean) => {
    const clean = (e: Entries) => Object.fromEntries(Object.entries(e).map(([k, v]) => [k, { value: v.value, notes: v.notes ?? "" }]));
    run(
      () => saveInspection(carId, { panels: clean(panels), checks: clean(checks), notes, publicSummary: summary } as Parameters<typeof saveInspection>[1], approve),
      () => setAsking(null),
    );
  };
  const edit = (set: typeof setPanels) => (code: string, change: Partial<Entry>) => {
    set((e) => ({ ...e, [code]: { ...e[code], ...change } }));
    setState({});
  };

  return (
    <div className="space-y-6">
      <section className="rounded-lg border bg-white p-5 sm:p-7">
        <h2 className="text-lg font-bold">Body panels</h2>
        <p className="mt-1 mb-5 text-sm text-slate">Conditions appear on the website after approval. Notes never do.</p>
        <div className="grid items-start gap-8 xl:grid-cols-[1fr_26rem]">
          <EntryList entries={panels} labels={STORED_PANELS} options={CONDITION_CODES} onChange={edit(setPanels)} />
          <PanelMap panels={toInspection({ summary: null, approvedAt: "", panels: values(panels), checks: {} }).panels} className="xl:sticky xl:top-6" />
        </div>
      </section>

      <section className="rounded-lg border bg-white p-5 sm:p-7">
        <h2 className="mb-5 text-lg font-bold">Mechanical</h2>
        <EntryList entries={checks} labels={CHECK_ITEMS} options={RESULTS} onChange={edit(setChecks)} />
      </section>

      <section className="grid gap-5 rounded-lg border bg-white p-5 sm:p-7 lg:grid-cols-2">
        <Field id="insp-summary" label="Final remarks for buyers" hint="Shown on the website with the report">
          <Textarea id="insp-summary" value={summary} maxLength={500} onChange={(e) => setSummary(e.target.value)} />
        </Field>
        <Field id="insp-notes" label="Private notes" hint="Defects, repairs and recommendations, for staff only">
          <Textarea id="insp-notes" value={notes} maxLength={2000} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </section>

      <section className="sticky bottom-0 z-10 -mx-4 border-t bg-white p-4 sm:mx-0 sm:rounded-lg sm:border">
        <div className="flex flex-wrap items-center gap-3">
          <Button disabled={pending} onClick={() => save(false)}>
            {pending && !asking ? "Saving…" : "Save draft"}
          </Button>
          <Button variant="gold" disabled={pending} aria-expanded={asking === "approve"} onClick={() => setAsking("approve")}>
            Approve
          </Button>
          <Button variant="ghost" disabled={pending} aria-expanded={asking === "discard"} onClick={() => setAsking("discard")}>
            Discard
          </Button>
          <p className="text-sm text-slate">{left ? `${left} of ${all.length} not inspected` : "Everything is inspected"}</p>
          <Message state={state} />
        </div>
        {asking && (
          <div className="mt-3 flex flex-wrap items-center gap-3 rounded-md bg-ivory/60 px-4 py-3 text-sm">
            <p className="grow">
              {asking === "approve"
                ? `The report is locked and shown to buyers once the car is published.${left ? ` ${left} items will be shown as not inspected.` : ""} You confirm that you checked what is recorded here.`
                : "This draft will be deleted. Earlier approved reports are kept."}
            </p>
            <Button size="sm" variant={asking === "approve" ? "ink" : "danger"} disabled={pending} onClick={() => (asking === "approve" ? save(true) : run(() => discardInspection(carId)))}>
              {pending ? "Please wait…" : asking === "approve" ? "Yes, approve" : "Yes, discard"}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setAsking(null)}>
              Cancel
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}

function EntryList({ entries, labels, options, onChange }: { entries: Entries; labels: Record<string, string>; options: Record<string, string>; onChange: (code: string, change: Partial<Entry>) => void }) {
  return (
    <ul className="divide-y border-y">
      {Object.entries(labels)
        .filter(([code]) => entries[code])
        .map(([code, label]) => (
          <li key={code} className="grid items-center gap-x-4 gap-y-2 py-3 sm:grid-cols-[11rem_11rem_1fr]">
            <span className="text-sm font-semibold">{label}</span>
            <Select aria-label={`${label}: condition`} value={entries[code].value} onChange={(e) => onChange(code, { value: e.target.value })}>
              {Object.entries(options).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </Select>
            <Input aria-label={`${label}: private note`} placeholder="Private note" maxLength={300} value={entries[code].notes ?? ""} onChange={(e) => onChange(code, { notes: e.target.value })} />
          </li>
        ))}
    </ul>
  );
}
