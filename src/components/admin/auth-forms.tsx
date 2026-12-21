"use client";

import Link from "next/link";
import { useActionState, useEffect } from "react";
import { choosePassword, login, openEmailLink, requestReset } from "@/app/staff/actions";
import type { FormState } from "@/lib/staff/act";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";

const start: FormState = {};

/** Opens the page an answer points to, with a full load, so it sees the new sign-in. */
function useGo(state: FormState) {
  useEffect(() => {
    if (state.go) window.location.replace(state.go);
  }, [state]);
  return Boolean(state.go);
}

export function Message({ state }: { state: FormState }) {
  return (
    <div aria-live="polite">
      {state.error && <p className="rounded-md bg-danger-soft px-3 py-2.5 text-sm font-medium text-danger">{state.error}</p>}
      {state.message && <p className="rounded-md bg-good-soft px-3 py-2.5 text-sm font-medium text-good">{state.message}</p>}
    </div>
  );
}

const Submit = ({ pending, children }: { pending: boolean; children: string }) => (
  <Button type="submit" variant="gold" size="lg" className="w-full" disabled={pending}>
    {pending ? "Please wait…" : children}
  </Button>
);

export function LoginForm({ next }: { next: string }) {
  const [state, action, sending] = useActionState(login, start);
  const pending = useGo(state) || sending;
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <Message state={state} />
      <Field id="email" label="Email">
        <Input id="email" name="email" type="email" autoComplete="username" required defaultValue={state.email} />
      </Field>
      <Field id="password" label="Password">
        <Input id="password" name="password" type="password" autoComplete="current-password" required />
      </Field>
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <label className="flex min-h-11 items-center gap-2.5 text-sm">
          <input type="checkbox" name="keep" className="size-4.5 accent-gold-deep" /> Keep me signed in
        </label>
        <Link href="/staff/forgot-password" className="inline-flex min-h-11 items-center text-sm font-semibold text-gold-deep underline underline-offset-4">
          Forgot password?
        </Link>
      </div>
      <Submit pending={pending}>Sign in</Submit>
    </form>
  );
}

export function ForgotForm() {
  const [state, action, pending] = useActionState(requestReset, start);
  return (
    <form action={action} className="space-y-4">
      <Message state={state} />
      {!state.message && (
        <>
          <Field id="reset-email" label="Email">
            <Input id="reset-email" name="email" type="email" autoComplete="username" required defaultValue={state.email} />
          </Field>
          <Submit pending={pending}>Send me a link</Submit>
        </>
      )}
      <Link href="/staff/login" className="inline-flex min-h-11 items-center text-sm font-semibold text-gold-deep underline underline-offset-4">
        Back to sign in
      </Link>
    </form>
  );
}

export function PasswordForm() {
  const [state, action, sending] = useActionState(choosePassword, start);
  const pending = useGo(state) || sending;
  return (
    <form action={action} className="space-y-4">
      <Message state={state} />
      <Field id="new-password" label="New password" hint="At least 10 characters">
        <Input id="new-password" name="password" type="password" autoComplete="new-password" minLength={10} required aria-describedby="new-password-note" />
      </Field>
      <Field id="repeat-password" label="New password again">
        <Input id="repeat-password" name="again" type="password" autoComplete="new-password" minLength={10} required />
      </Field>
      <Submit pending={pending}>Save password</Submit>
    </form>
  );
}

/** A button, not an automatic redirect: mail scanners open links, and opening one would use it up. */
export function ConfirmForm({ type, tokenHash }: { type: string; tokenHash: string }) {
  const [state, action, sending] = useActionState(openEmailLink, start);
  const pending = useGo(state) || sending;
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="token_hash" value={tokenHash} />
      <Message state={state} />
      {state.error ? (
        <Link href="/staff/forgot-password" className="inline-flex min-h-11 items-center text-sm font-semibold text-gold-deep underline underline-offset-4">
          Ask for a new link
        </Link>
      ) : (
        <Submit pending={pending}>Continue</Submit>
      )}
    </form>
  );
}
