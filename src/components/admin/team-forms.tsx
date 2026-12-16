"use client";

import { useActionState, useState } from "react";
import { addStaff, changeRole, removeStaff, resetStaffPassword } from "@/app/staff/actions";
import type { FormState } from "@/lib/staff/act";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { ROLES, type Role } from "@/lib/staff/roles";
import { Message } from "./auth-forms";

const start: FormState = {};
const options = Object.entries(ROLES).map(([value, r]) => (
  <option key={value} value={value}>
    {r.label}
  </option>
));

export function AddStaffForm() {
  const [state, action, pending] = useActionState(addStaff, start);
  return (
    <form action={action} className="space-y-4">
      <Message state={state} />
      {state.password && (
        <p className="rounded-md border px-3 py-2.5 text-sm">
          Temporary password, shown once: <code className="font-bold break-all select-all">{state.password}</code>
        </p>
      )}
      <Field id="new-email" label="Email">
        <Input id="new-email" name="email" type="email" autoComplete="off" required defaultValue={state.email} />
      </Field>
      <Field id="new-role" label="Role">
        <Select id="new-role" name="role" required defaultValue="sales_rep">
          {options}
        </Select>
      </Field>
      <Button type="submit" variant="gold" disabled={pending}>
        {pending ? "Adding…" : "Add person"}
      </Button>
    </form>
  );
}

type Person = { userId: string; email: string; role: Role; added: string };

export function StaffRow({ person, isYou, canChange, canReset }: { person: Person; isYou: boolean; canChange: boolean; canReset: boolean }) {
  const [role, saveRole, saving] = useActionState(changeRole, start);
  const [removed, remove, removing] = useActionState(removeStaff, start);
  const [reset, sendReset, sending] = useActionState(resetStaffPassword, start);
  const [choice, setChoice] = useState<Role>(person.role);
  const [asking, setAsking] = useState(false);
  const last = [role, removed, reset].reduce((a, b) => ((b.at ?? 0) > (a.at ?? 0) ? b : a));
  const id = <input type="hidden" name="userId" value={person.userId} />;

  return (
    <li className="py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">
            {person.email} {isYou && <span className="font-normal text-slate">(you)</span>}
          </p>
          <p className="text-sm text-slate">
            {ROLES[person.role]?.label ?? person.role}, added {person.added}
          </p>
        </div>
        {canChange && !isYou && (
          <div className="flex flex-wrap items-center gap-2">
            <form action={saveRole} className="flex items-center gap-2">
              {id}
              <Select name="role" aria-label={`Role for ${person.email}`} value={choice} onChange={(e) => setChoice(e.target.value as Role)} className="w-44">
                {options}
              </Select>
              {choice !== person.role && (
                <Button type="submit" variant="ink" disabled={saving}>
                  {saving ? "Saving…" : "Save"}
                </Button>
              )}
            </form>
            {canReset && (
              <form action={sendReset}>
                {id}
                <Button type="submit" variant="outline" disabled={sending}>
                  {sending ? "Sending…" : "Reset password"}
                </Button>
              </form>
            )}
            <Button type="button" variant="outline" aria-expanded={asking} onClick={() => setAsking(!asking)}>
              Remove
            </Button>
          </div>
        )}
      </div>
      {asking && (
        <form action={remove} className="mt-3 flex flex-wrap items-center gap-3 rounded-md bg-danger-soft px-4 py-3 text-sm">
          {id}
          <p className="grow">{person.email} will lose access straight away. Their past work stays in the records.</p>
          <Button type="submit" variant="danger" size="sm" disabled={removing}>
            {removing ? "Removing…" : "Yes, remove"}
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => setAsking(false)}>
            Cancel
          </Button>
        </form>
      )}
      {(last.error || last.message) && (
        <div className="mt-3">
          <Message state={last} />
        </div>
      )}
    </li>
  );
}
