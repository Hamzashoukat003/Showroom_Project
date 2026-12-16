"use client";

import { Copy, CopyCheck } from "lucide-react";
import { useState } from "react";
import { cancelJob, connectTestChannel, disconnectAccount, markPosted, retryJob } from "@/app/staff/(portal)/social/actions";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Message } from "./auth-forms";
import { useAction } from "./use-action";

export function CopyText({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      size="sm"
      variant="outline"
      onClick={async () => {
        await navigator.clipboard.writeText(text).catch(() => null);
        setDone(true);
        setTimeout(() => setDone(false), 2000);
      }}
    >
      {done ? <CopyCheck aria-hidden /> : <Copy aria-hidden />} <span aria-live="polite">{done ? "Copied" : label}</span>
    </Button>
  );
}

export function JobButtons({ id, name, canRetry, canCancel }: { id: string; name: string; canRetry: boolean; canCancel: boolean }) {
  const { state, pending, run } = useAction();
  return (
    <div className="flex flex-wrap items-center gap-2">
      {canRetry && (
        <Button size="sm" disabled={pending} onClick={() => run(() => retryJob(id))} aria-label={`Try ${name} again`}>
          Try again
        </Button>
      )}
      {canCancel && (
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => cancelJob(id))} aria-label={`Cancel ${name}`}>
          Cancel
        </Button>
      )}
      <Message state={state} />
    </div>
  );
}

export function PostedForm({ id }: { id: string }) {
  const { state, pending, run } = useAction();
  const [url, setUrl] = useState("");
  return (
    <form
      onSubmit={(ev) => {
        ev.preventDefault();
        run(() => markPosted(id, url));
      }}
      className="flex flex-wrap items-end gap-2"
      noValidate
    >
      <Field id={`olx-url-${id}`} label="Address of your OLX listing" error={state.errors?.url} className="min-w-60 grow">
        <Input id={`olx-url-${id}`} type="url" inputMode="url" placeholder="https://www.olx.com.pk/item/…" value={url} onChange={(e) => setUrl(e.target.value)} aria-invalid={Boolean(state.errors?.url)} aria-describedby={`olx-url-${id}-note`} />
      </Field>
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Mark as posted"}
      </Button>
      {state.error && <Message state={state} />}
    </form>
  );
}

export function ConnectTest() {
  const { state, pending, run } = useAction();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => connectTestChannel())}>
        Connect the test channel
      </Button>
      <Message state={state} />
    </div>
  );
}

export function Disconnect({ id, name }: { id: string; name: string }) {
  const { state, pending, run } = useAction();
  const [sure, setSure] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {sure ? (
        <>
          <Button size="sm" variant="danger" disabled={pending} onClick={() => run(() => disconnectAccount(id))}>
            Yes, disconnect
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setSure(false)}>
            Keep it
          </Button>
        </>
      ) : (
        <Button size="sm" variant="ghost" onClick={() => setSure(true)} aria-label={`Disconnect ${name}`}>
          Disconnect
        </Button>
      )}
      <Message state={state} />
    </div>
  );
}
