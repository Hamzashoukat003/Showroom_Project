"use client";

import { useRef, useState } from "react";
import { addFollowUp, addNote, changeLead, completeFollowUp, createLead, saveCustomer } from "@/app/staff/(portal)/leads/actions";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import type { FormState } from "@/lib/staff/act";
import { FOLLOW_UP_KINDS, KINDS, NOTE_KINDS, OPEN, SOURCES, STATUSES, type LeadStatus } from "@/lib/staff/crm-fields";
import { Message } from "./auth-forms";
import { useAction } from "./use-action";

type Choice = { id: string; label: string };
type CustomerValues = Partial<Record<"name" | "phone" | "email" | "city" | "budgetMinPkr" | "budgetMaxPkr" | "preferences", string | null>>;

const money = (v: string | null | undefined) => (v ? Number(v).toLocaleString("en-US") : "");

export function Options({ choices, empty }: { choices: Record<string, string> | Choice[]; empty?: string }) {
  const list = Array.isArray(choices) ? choices.map((c) => [c.id, c.label]) : Object.entries(choices);
  return (
    <>
      {empty !== undefined && <option value="">{empty}</option>}
      {list.map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </>
  );
}

/** Customer fields, shared by the new lead form and the customer page. `p` keeps ids unique across pages. */
function CustomerFields({ p, state, values }: { p: string; state: FormState; values?: CustomerValues }) {
  const e = state.errors ?? {};
  const f = (k: string) => `${p}-${k}`;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field id={f("name")} label="Name" required error={e.name}>
        <Input id={f("name")} name="name" autoComplete="off" defaultValue={values?.name ?? ""} maxLength={100} aria-invalid={Boolean(e.name)} aria-describedby={`${f("name")}-note`} />
      </Field>
      <Field id={f("phone")} label="Mobile number" required error={e.phone} hint="The same number on two leads keeps one customer record">
        <Input id={f("phone")} name="phone" type="tel" inputMode="tel" autoComplete="off" placeholder="0300 1234567" defaultValue={values?.phone ?? ""} maxLength={20} aria-invalid={Boolean(e.phone)} aria-describedby={`${f("phone")}-note`} />
      </Field>
      <Field id={f("email")} label="Email" error={e.email}>
        <Input id={f("email")} name="email" type="email" autoComplete="off" defaultValue={values?.email ?? ""} aria-invalid={Boolean(e.email)} aria-describedby={`${f("email")}-note`} />
      </Field>
      <Field id={f("city")} label="City" error={e.city}>
        <Input id={f("city")} name="city" defaultValue={values?.city ?? ""} maxLength={80} aria-invalid={Boolean(e.city)} aria-describedby={`${f("city")}-note`} />
      </Field>
      <Field id={f("budgetMinPkr")} label="Budget from (PKR)" error={e.budgetMinPkr}>
        <Input id={f("budgetMinPkr")} name="budgetMinPkr" inputMode="numeric" defaultValue={money(values?.budgetMinPkr)} aria-invalid={Boolean(e.budgetMinPkr)} aria-describedby={`${f("budgetMinPkr")}-note`} />
      </Field>
      <Field id={f("budgetMaxPkr")} label="Budget up to (PKR)" error={e.budgetMaxPkr}>
        <Input id={f("budgetMaxPkr")} name="budgetMaxPkr" inputMode="numeric" defaultValue={money(values?.budgetMaxPkr)} aria-invalid={Boolean(e.budgetMaxPkr)} aria-describedby={`${f("budgetMaxPkr")}-note`} />
      </Field>
      <Field id={f("preferences")} label="What they are looking for" error={e.preferences} hint="Models, year, colour, automatic or manual, anything else" className="sm:col-span-2">
        <Textarea id={f("preferences")} name="preferences" defaultValue={values?.preferences ?? ""} maxLength={1000} className="min-h-20" aria-invalid={Boolean(e.preferences)} aria-describedby={`${f("preferences")}-note`} />
      </Field>
    </div>
  );
}

export function NewLeadForm({ customer, cars, staff, car, canAssign }: { customer: { id: string; name: string; phone: string } | null; cars: Choice[]; staff: Choice[] | null; car: string; canAssign: boolean }) {
  const { state, pending, run } = useAction();
  const e = state.errors ?? {};
  return (
    <form
      onSubmit={(ev) => {
        ev.preventDefault();
        const data = new FormData(ev.currentTarget);
        run(() => createLead(data));
      }}
      className="space-y-6"
      noValidate
    >
      <section className="rounded-lg border bg-white p-5 sm:p-7">
        <h2 className="mb-5 text-lg font-bold">Customer</h2>
        {customer ? (
          <>
            <input type="hidden" name="customerId" value={customer.id} />
            <p className="font-semibold">{customer.name}</p>
            <p className="text-sm text-slate">{customer.phone}</p>
          </>
        ) : (
          <CustomerFields p="new" state={state} />
        )}
      </section>
      <section className="rounded-lg border bg-white p-5 sm:p-7">
        <h2 className="mb-5 text-lg font-bold">Lead</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="lead-source" label="Came from" required error={e.source}>
            <Select id="lead-source" name="source" defaultValue="" aria-invalid={Boolean(e.source)} aria-describedby="lead-source-note">
              <Options choices={SOURCES} empty="Choose…" />
            </Select>
          </Field>
          <Field id="lead-kind" label="The customer" required error={e.kind}>
            <Select id="lead-kind" name="kind" defaultValue="buy">
              <Options choices={KINDS} />
            </Select>
          </Field>
          <Field id="lead-car" label="Car they asked about">
            <Select id="lead-car" name="vehicleId" defaultValue={car}>
              <Options choices={cars} empty="No particular car" />
            </Select>
          </Field>
          {canAssign && staff ? (
            <Field id="lead-assign" label="Assign to">
              <Select id="lead-assign" name="assignedTo" defaultValue="">
                <Options choices={staff} empty="Nobody yet" />
              </Select>
            </Field>
          ) : (
            <p className="self-end pb-3 text-sm text-slate">The lead will be assigned to you.</p>
          )}
          <Field id="lead-note" label="What was said" error={e.note} className="sm:col-span-2">
            <Textarea id="lead-note" name="note" maxLength={4000} aria-invalid={Boolean(e.note)} aria-describedby="lead-note-note" />
          </Field>
        </div>
      </section>
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" variant="gold" disabled={pending}>
          {pending ? "Saving…" : "Add lead"}
        </Button>
        <Message state={Object.keys(e).length ? { error: "Check the fields marked in red." } : state} />
      </div>
    </form>
  );
}

export function CustomerForm({ id, values }: { id: string; values: CustomerValues }) {
  const { state, pending, run } = useAction();
  return (
    <form
      onSubmit={(ev) => {
        ev.preventDefault();
        const data = new FormData(ev.currentTarget);
        run(() => saveCustomer(id, data));
      }}
      noValidate
      className="space-y-5"
    >
      <CustomerFields p="cust" state={state} values={values} />
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save customer"}
        </Button>
        <Message state={state.errors ? { error: "Check the fields marked in red." } : state} />
      </div>
    </form>
  );
}

/** Stage, assignee and car of one lead. A sales executive sees "Take this lead" until it is theirs. */
export function LeadControls({ id, status, assignedTo, vehicleId, staff, cars, userId, canAssign }: { id: string; status: LeadStatus; assignedTo: string | null; vehicleId: string | null; staff: Choice[] | null; cars: Choice[]; userId: string; canAssign: boolean }) {
  const { state, pending, run } = useAction();
  const [to, setTo] = useState<string>(status);
  const [reason, setReason] = useState("");
  const locked = !canAssign && assignedTo !== userId;
  if (locked) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-slate">{assignedTo ? "This lead belongs to someone else." : "Nobody has this lead yet. Take it to work on it."}</p>
        {!assignedTo && (
          <Button variant="gold" disabled={pending} onClick={() => run(() => changeLead(id, { assignedTo: userId }))}>
            {pending ? "Please wait…" : "Take this lead"}
          </Button>
        )}
        <Message state={state} />
      </div>
    );
  }
  return (
    <div className="space-y-5">
      <form
        onSubmit={(ev) => {
          ev.preventDefault();
          run(() => changeLead(id, { status: to, ...(to === "lost" && { lostReason: reason }) }));
        }}
        className="space-y-3"
      >
        <Field id="lead-stage" label="Stage">
          <Select id="lead-stage" value={to} onChange={(e) => setTo(e.target.value)}>
            <Options choices={Object.fromEntries([...OPEN, "converted", "lost"].map((s) => [s, STATUSES[s as LeadStatus]]))} />
          </Select>
        </Field>
        {to === "lost" && status !== "lost" && (
          <Field id="lead-lost" label="Why was it lost?" required error={state.errors?.lostReason}>
            <Input id="lead-lost" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} aria-invalid={Boolean(state.errors?.lostReason)} aria-describedby="lead-lost-note" />
          </Field>
        )}
        {to !== status && (
          <Button type="submit" size="sm" disabled={pending}>
            {pending ? "Saving…" : "Change stage"}
          </Button>
        )}
      </form>
      {canAssign && staff && (
        <Field id="lead-owner" label="Assigned to">
          <Select id="lead-owner" value={assignedTo ?? ""} disabled={pending} onChange={(e) => run(() => changeLead(id, { assignedTo: e.target.value || null }))}>
            <Options choices={staff} empty="Nobody" />
          </Select>
        </Field>
      )}
      <Field id="lead-vehicle" label="Car">
        <Select id="lead-vehicle" value={vehicleId ?? ""} disabled={pending} onChange={(e) => run(() => changeLead(id, { vehicleId: e.target.value || null }))}>
          <Options choices={cars} empty="No particular car" />
        </Select>
      </Field>
      <Message state={state.errors ? {} : state} />
    </div>
  );
}

export function NoteForm({ id }: { id: string }) {
  const { state, pending, run } = useAction();
  const form = useRef<HTMLFormElement>(null);
  return (
    <form
      ref={form}
      onSubmit={(ev) => {
        ev.preventDefault();
        const data = new FormData(ev.currentTarget);
        run(
          () => addNote(id, data),
          (s) => s.error || s.errors || form.current?.reset(),
        );
      }}
      className="space-y-3"
    >
      <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
        <Field id="note-kind" label="Type">
          <Select id="note-kind" name="kind" defaultValue="call">
            <Options choices={NOTE_KINDS} />
          </Select>
        </Field>
        <Field id="note-body" label="What was said or done" error={state.errors?.body}>
          <Textarea id="note-body" name="body" maxLength={4000} className="min-h-20" aria-invalid={Boolean(state.errors?.body)} aria-describedby="note-body-note" />
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Saving…" : "Add to history"}
        </Button>
        <Message state={state.errors ? {} : state} />
      </div>
    </form>
  );
}

export function FollowUpForm({ id, staff, canAssign, min }: { id: string; staff: Choice[] | null; canAssign: boolean; min: string }) {
  const { state, pending, run } = useAction();
  const form = useRef<HTMLFormElement>(null);
  const e = state.errors ?? {};
  return (
    <form
      ref={form}
      onSubmit={(ev) => {
        ev.preventDefault();
        const data = new FormData(ev.currentTarget);
        run(
          () => addFollowUp(id, data),
          (s) => s.error || s.errors || form.current?.reset(),
        );
      }}
      className="space-y-3"
      noValidate
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="fu-kind" label="Type">
          <Select id="fu-kind" name="kind" defaultValue="call">
            <Options choices={FOLLOW_UP_KINDS} />
          </Select>
        </Field>
        <Field id="fu-when" label="When (Pakistan time)" error={e.when}>
          <Input id="fu-when" name="when" type="datetime-local" min={min} required aria-invalid={Boolean(e.when)} aria-describedby="fu-when-note" />
        </Field>
        {canAssign && staff && (
          <Field id="fu-who" label="Who" className="sm:col-span-2">
            <Select id="fu-who" name="assignedTo" defaultValue="">
              <Options choices={staff} empty="Whoever has the lead" />
            </Select>
          </Field>
        )}
        <Field id="fu-note" label="Reminder note" error={e.note} className="sm:col-span-2">
          <Input id="fu-note" name="note" maxLength={1000} aria-invalid={Boolean(e.note)} aria-describedby="fu-note-note" />
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Saving…" : "Schedule"}
        </Button>
        <Message state={state.errors ? {} : state} />
      </div>
    </form>
  );
}

/** "Done" with an optional outcome, on the lead page and in the follow-up calendar. */
export function FollowUpDone({ id, label }: { id: string; label: string }) {
  const { state, pending, run } = useAction();
  const [open, setOpen] = useState(false);
  const [outcome, setOutcome] = useState("");
  if (!open) {
    return (
      <Button size="sm" variant="outline" aria-label={`Mark done: ${label}`} onClick={() => setOpen(true)}>
        Done
      </Button>
    );
  }
  return (
    <form
      onSubmit={(ev) => {
        ev.preventDefault();
        run(() => completeFollowUp(id, outcome));
      }}
      className="mt-2 flex w-full flex-wrap items-end gap-2"
    >
      <Field id={`out-${id}`} label="What happened? (optional)" error={state.errors?.outcome} className="grow">
        <Input id={`out-${id}`} value={outcome} maxLength={1000} onChange={(e) => setOutcome(e.target.value)} autoFocus />
      </Field>
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "Saving…" : "Mark done"}
      </Button>
      <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
        Cancel
      </Button>
      {state.error && <Message state={state} />}
    </form>
  );
}
