"use client";

import { useId, useRef, useState } from "react";
import { addExpense, addPayment, cancelSale, createSale, finalizeSale, updateSale, voidExpense, voidPayment } from "@/app/staff/(portal)/sales/actions";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { pkrShort } from "@/lib/format";
import type { FormState } from "@/lib/staff/act";
import { EXPENSE_CATEGORIES, PAYMENT_KINDS, PAYMENT_METHODS, readMoney } from "@/lib/staff/finance-fields";
import { Message } from "./auth-forms";
import { Options } from "./lead-forms";
import { useAction } from "./use-action";

type Choice = { id: string; label: string };
const grouped = (v: string | null | undefined) => (v ? Number(v).toLocaleString("en-US") : "");
const fieldState = (s: FormState) => (s.errors ? { error: "Check the fields marked in red." } : s);

/** A rupee amount. Says it back in lakh or crore, so a missing zero is noticed before saving. */
function Money({ id, name, label, error, value, onChange, defaultValue, hint, required }: { id: string; name: string; label: string; error?: string; value?: string; onChange?: (v: string) => void; defaultValue?: string; hint?: string; required?: boolean }) {
  const [own, setOwn] = useState(defaultValue ?? "");
  const v = value ?? own;
  const n = readMoney(v);
  return (
    <Field id={id} label={label} required={required} error={error} hint={n ? `${pkrShort(Number(n))}${hint ? `. ${hint}` : ""}` : hint}>
      <Input
        id={id}
        name={name}
        inputMode="decimal"
        autoComplete="off"
        value={v}
        onChange={(e) => (onChange ?? setOwn)(e.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={`${id}-note`}
      />
    </Field>
  );
}

type Car = { id: string; label: string; askingPricePkr: string | null };

export function NewSaleForm({
  cars,
  car,
  buyer,
  staff,
  self,
  today,
}: {
  cars: Car[];
  car: string;
  /** From a lead or a customer record. Without one, staff type the buyer's name and number. */
  buyer: { leadId?: string; customerId?: string; name: string; phone: string } | null;
  /** Null for a sales executive, who always records their own sale. */
  staff: Choice[] | null;
  self: string | null;
  today: string;
}) {
  const { state, pending, run } = useAction();
  const e = state.errors ?? {};
  const [carId, setCarId] = useState(car);
  const asking = (id: string) => grouped(cars.find((c) => c.id === id)?.askingPricePkr);
  const [price, setPrice] = useState(asking(car));
  return (
    <form
      onSubmit={(ev) => {
        ev.preventDefault();
        const data = new FormData(ev.currentTarget);
        run(() => createSale(data));
      }}
      className="space-y-6"
      noValidate
    >
      <section className="rounded-lg border bg-white p-5 sm:p-7">
        <h2 className="mb-5 text-lg font-bold">Buyer</h2>
        {buyer ? (
          <>
            {buyer.leadId && <input type="hidden" name="leadId" value={buyer.leadId} />}
            {buyer.customerId && <input type="hidden" name="customerId" value={buyer.customerId} />}
            <p className="font-semibold">{buyer.name}</p>
            <p className="text-sm text-slate">{buyer.phone}</p>
            {buyer.leadId && <p className="mt-2 text-sm text-slate">The lead moves to Converted when the sale is finalised.</p>}
          </>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="sale-buyer" label="Name" required error={e.buyerName}>
              <Input id="sale-buyer" name="buyerName" autoComplete="off" maxLength={100} aria-invalid={Boolean(e.buyerName)} aria-describedby="sale-buyer-note" />
            </Field>
            <Field id="sale-phone" label="Mobile number" required error={e.buyerPhone} hint="An existing customer with this number is used">
              <Input id="sale-phone" name="buyerPhone" type="tel" inputMode="tel" autoComplete="off" placeholder="0300 1234567" maxLength={20} aria-invalid={Boolean(e.buyerPhone)} aria-describedby="sale-phone-note" />
            </Field>
          </div>
        )}
      </section>
      <section className="rounded-lg border bg-white p-5 sm:p-7">
        <h2 className="mb-5 text-lg font-bold">Sale</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="sale-car" label="Car" required error={e.vehicleId} hint="Cars already in a sale are not listed" className="sm:col-span-2">
            <Select
              id="sale-car"
              name="vehicleId"
              value={carId}
              onChange={(ev) => {
                // Start from the asking price, unless a price has been typed for the previous car.
                if (!price || price === asking(carId)) setPrice(asking(ev.target.value));
                setCarId(ev.target.value);
              }}
              aria-invalid={Boolean(e.vehicleId)}
              aria-describedby="sale-car-note"
            >
              <Options choices={cars} empty="Choose…" />
            </Select>
          </Field>
          <Money id="sale-price" name="salePricePkr" label="Agreed price (PKR)" required error={e.salePricePkr} value={price} onChange={setPrice} hint={carId && asking(carId) && price !== asking(carId) ? `Asking was ${asking(carId)}` : undefined} />
          <Field id="sale-date" label="Sale date" required error={e.saleDate}>
            <Input id="sale-date" name="saleDate" type="date" defaultValue={today} max={today} aria-invalid={Boolean(e.saleDate)} aria-describedby="sale-date-note" />
          </Field>
          {staff ? (
            <Field id="sale-person" label="Salesperson" required error={e.salespersonId}>
              <Select id="sale-person" name="salespersonId" defaultValue={self ?? ""} aria-invalid={Boolean(e.salespersonId)} aria-describedby="sale-person-note">
                <Options choices={staff} empty={self ? undefined : "Choose…"} />
              </Select>
            </Field>
          ) : (
            <p className="self-end pb-3 text-sm text-slate">The sale is recorded as yours.</p>
          )}
          <Field id="sale-notes" label="Notes" error={e.notes} hint="Printed on the invoice: what is included, transfer terms and so on" className="sm:col-span-2">
            <Textarea id="sale-notes" name="notes" maxLength={1000} className="min-h-20" aria-invalid={Boolean(e.notes)} aria-describedby="sale-notes-note" />
          </Field>
        </div>
      </section>
      <p className="text-sm text-slate">The sale starts as a draft and the car shows as reserved on the website. It counts as sold only once it is finalised.</p>
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" variant="gold" disabled={pending}>
          {pending ? "Saving…" : "Record the sale"}
        </Button>
        <Message state={fieldState(state)} />
      </div>
    </form>
  );
}

export function SaleDraftForm({ id, values, staff }: { id: string; values: { salePricePkr: string; saleDate: string; notes: string | null; salespersonId: string }; staff: Choice[] | null }) {
  const { state, pending, run } = useAction();
  const e = state.errors ?? {};
  return (
    <form
      onSubmit={(ev) => {
        ev.preventDefault();
        const data = new FormData(ev.currentTarget);
        run(() => updateSale(id, data));
      }}
      className="space-y-4"
      noValidate
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Money id="edit-price" name="salePricePkr" label="Agreed price (PKR)" required error={e.salePricePkr} defaultValue={grouped(values.salePricePkr)} />
        <Field id="edit-date" label="Sale date" required error={e.saleDate}>
          <Input id="edit-date" name="saleDate" type="date" defaultValue={values.saleDate} aria-invalid={Boolean(e.saleDate)} aria-describedby="edit-date-note" />
        </Field>
        {staff && (
          <Field id="edit-person" label="Salesperson" className="sm:col-span-2">
            <Select id="edit-person" name="salespersonId" defaultValue={values.salespersonId}>
              <Options choices={staff} />
            </Select>
          </Field>
        )}
        <Field id="edit-notes" label="Notes" error={e.notes} hint="Printed on the invoice" className="sm:col-span-2">
          <Textarea id="edit-notes" name="notes" defaultValue={values.notes ?? ""} maxLength={1000} className="min-h-20" aria-invalid={Boolean(e.notes)} aria-describedby="edit-notes-note" />
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Saving…" : "Save changes"}
        </Button>
        <Message state={fieldState(state)} />
      </div>
    </form>
  );
}

/** Asks once more before a step that cannot be undone by the person taking it. */
export function FinalizeSale({ id, blocked }: { id: string; blocked: string | null }) {
  const { state, pending, run } = useAction();
  const [sure, setSure] = useState(false);
  if (blocked) return <p className="text-sm text-slate">{blocked}</p>;
  return (
    <div className="space-y-3">
      {sure ? (
        <>
          <p className="text-sm">The price and buyer are then locked, the invoice is issued and the car shows as sold. Only the owner can cancel a finalised sale.</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="gold" disabled={pending} onClick={() => run(() => finalizeSale(id))}>
              {pending ? "Finalising…" : "Yes, finalise"}
            </Button>
            <Button variant="ghost" onClick={() => setSure(false)}>
              Not yet
            </Button>
          </div>
        </>
      ) : (
        <Button variant="gold" onClick={() => setSure(true)}>
          Finalise the sale
        </Button>
      )}
      <Message state={state} />
    </div>
  );
}

/** A reason, then the change. Used to cancel a sale and to void a payment or a cost. */
function WithReason({ title, what, confirm, go, danger }: { title: string; what: string; confirm: string; go: (reason: string) => Promise<FormState>; danger?: boolean }) {
  const { state, pending, run } = useAction();
  const [open, setOpen] = useState(false);
  const [why, setWhy] = useState("");
  const id = `why${useId().replace(/:/g, "")}`;
  if (!open) {
    return (
      <Button size="sm" variant={danger ? "outline" : "ghost"} aria-label={`${title}: ${what}`} onClick={() => setOpen(true)}>
        {title}
      </Button>
    );
  }
  return (
    <form
      onSubmit={(ev) => {
        ev.preventDefault();
        run(() => go(why));
      }}
      className="mt-2 flex w-full flex-wrap items-end gap-2"
      noValidate
    >
      <Field id={id} label={`Why? (${what})`} error={state.errors?.reason} className="min-w-48 grow">
        <Input id={id} value={why} maxLength={300} onChange={(e) => setWhy(e.target.value)} autoFocus aria-invalid={Boolean(state.errors?.reason)} aria-describedby={`${id}-note`} />
      </Field>
      <Button type="submit" size="sm" variant="danger" disabled={pending}>
        {pending ? "Saving…" : confirm}
      </Button>
      <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
        Keep it
      </Button>
      {state.error && (
        <div className="w-full">
          <Message state={state} />
        </div>
      )}
    </form>
  );
}

export const CancelSale = ({ id, what }: { id: string; what: string }) => <WithReason title="Cancel the sale" what={what} confirm="Cancel the sale" go={(r) => cancelSale(id, r)} danger />;
export const VoidPayment = ({ id, what }: { id: string; what: string }) => <WithReason title="Void" what={what} confirm="Void it" go={(r) => voidPayment(id, r)} />;
export const VoidExpense = ({ id, what }: { id: string; what: string }) => <WithReason title="Void" what={what} confirm="Void it" go={(r) => voidExpense(id, r)} />;

export function PaymentForm({ saleId, balance, received, today, cancelled }: { saleId: string; balance: number; received: number; today: string; cancelled: boolean }) {
  const { state, pending, run } = useAction();
  const form = useRef<HTMLFormElement>(null);
  const e = state.errors ?? {};
  // A cancelled sale can only give money back; a paid sale has nothing more to take.
  const kinds = Object.fromEntries(Object.entries(PAYMENT_KINDS).filter(([k]) => (k === "refund" ? received > 0 : !cancelled && balance > 0)));
  const [chosen, setKind] = useState(Object.keys(kinds)[0] ?? "");
  const [method, setMethod] = useState("cash");
  const [round, setRound] = useState(0);
  if (!Object.keys(kinds).length) return null;
  // The choices change when the sale is cancelled or paid off; fall back to the first one still allowed.
  const kind = Object.hasOwn(kinds, chosen) ? chosen : Object.keys(kinds)[0];
  const limit = kind === "refund" ? `Up to ${pkrShort(received)} received` : `Balance ${pkrShort(balance)}`;
  return (
    <form
      ref={form}
      onSubmit={(ev) => {
        ev.preventDefault();
        const data = new FormData(ev.currentTarget);
        run(
          () => addPayment(saleId, data),
          (s) => {
            if (!s.error && !s.errors) {
              form.current?.reset();
              setKind(Object.keys(kinds)[0] ?? "");
              setMethod("cash");
              setRound((r) => r + 1);
            }
          },
        );
      }}
      className="space-y-4"
      noValidate
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="pay-kind" label="Type">
          <Select id="pay-kind" name="kind" value={kind} onChange={(ev) => setKind(ev.target.value)}>
            <Options choices={kinds} />
          </Select>
        </Field>
        <Money key={`${kind}-${round}`} id="pay-amount" name="amountPkr" label="Amount (PKR)" required error={e.amountPkr} hint={limit} />
        <Field id="pay-method" label="Paid by">
          <Select id="pay-method" name="method" value={method} onChange={(ev) => setMethod(ev.target.value)}>
            <Options choices={PAYMENT_METHODS} />
          </Select>
        </Field>
        <Field id="pay-date" label={kind === "refund" ? "Paid back on" : "Received on"} required error={e.receivedOn}>
          <Input id="pay-date" name="receivedOn" type="date" defaultValue={today} max={today} aria-invalid={Boolean(e.receivedOn)} aria-describedby="pay-date-note" />
        </Field>
        <Field id="pay-ref" label={method === "cheque" ? "Cheque number" : "Reference"} required={method === "cheque"} error={e.reference} hint={method === "bank_transfer" ? "Transaction ID from the bank" : undefined}>
          <Input id="pay-ref" name="reference" maxLength={120} autoComplete="off" aria-invalid={Boolean(e.reference)} aria-describedby="pay-ref-note" />
        </Field>
        <Field id="pay-note" label="Note" error={e.note}>
          <Input id="pay-note" name="note" maxLength={500} aria-invalid={Boolean(e.note)} aria-describedby="pay-note-note" />
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : kind === "refund" ? "Record the refund" : "Record the payment"}
        </Button>
        <Message state={fieldState(state)} />
      </div>
    </form>
  );
}

export function ExpenseForm({ vehicleId, today }: { vehicleId: string; today: string }) {
  const { state, pending, run } = useAction();
  const form = useRef<HTMLFormElement>(null);
  const [round, setRound] = useState(0);
  const e = state.errors ?? {};
  return (
    <form
      ref={form}
      onSubmit={(ev) => {
        ev.preventDefault();
        const data = new FormData(ev.currentTarget);
        run(
          () => addExpense(vehicleId, data),
          (s) => {
            if (!s.error && !s.errors) {
              form.current?.reset();
              setRound((r) => r + 1);
            }
          },
        );
      }}
      className="space-y-4"
      noValidate
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="cost-cat" label="What for">
          <Select id="cost-cat" name="category" defaultValue="repair">
            <Options choices={EXPENSE_CATEGORIES} />
          </Select>
        </Field>
        <Money key={round} id="cost-amount" name="amountPkr" label="Amount (PKR)" required error={e.amountPkr} />
        <Field id="cost-date" label="Paid on" required error={e.incurredOn}>
          <Input id="cost-date" name="incurredOn" type="date" defaultValue={today} max={today} aria-invalid={Boolean(e.incurredOn)} aria-describedby="cost-date-note" />
        </Field>
        <Field id="cost-vendor" label="Paid to" error={e.vendor} hint="Workshop, agent or person">
          <Input id="cost-vendor" name="vendor" maxLength={120} aria-invalid={Boolean(e.vendor)} aria-describedby="cost-vendor-note" />
        </Field>
        <Field id="cost-note" label="Note" error={e.note} className="sm:col-span-2">
          <Input id="cost-note" name="note" maxLength={500} aria-invalid={Boolean(e.note)} aria-describedby="cost-note-note" />
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Add the cost"}
        </Button>
        <Message state={fieldState(state)} />
      </div>
    </form>
  );
}
