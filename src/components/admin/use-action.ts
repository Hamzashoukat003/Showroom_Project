"use client";

import { useState, useTransition } from "react";
import type { FormState } from "@/lib/staff/act";

const OFFLINE = "That did not go through. Check your connection and try again.";

/** Runs a server action from a click or a submit, without React clearing the form afterwards. */
export function useAction() {
  const [state, setState] = useState<FormState>({});
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<FormState>, done?: (s: FormState) => void) =>
    start(async () => {
      // A redirect arrives as a thrown signal that React must see, so only network failures are caught.
      const s = await fn().catch((e: unknown) => {
        if (e instanceof TypeError) return { error: OFFLINE } as FormState;
        throw e;
      });
      setState(s ?? {});
      if (s) done?.(s);
    });
  return { state, setState, pending, run };
}
