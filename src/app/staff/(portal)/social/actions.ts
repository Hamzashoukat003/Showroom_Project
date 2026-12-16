"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { act, type FormState } from "@/lib/staff/act";
import { getOverview } from "@/lib/staff/social";
import { olxListingUrl, PLATFORM_NAME } from "@/lib/staff/social-fields";
import { callAs } from "@/lib/staff/session";

/*
 * Every argument comes from the browser, so each is checked here, and the showroom API checks it all again.
 * Only the owner and general managers may publish. Publishing never touches the car's website listing: a
 * failed post leaves the car exactly as it was.
 */

const RELOAD = "Please reload the page and try again.";
const DENIED = "Only the owner and general managers can publish to social media.";
const isId = (v: unknown): v is string => z.uuid().safeParse(v).success;
const quiet = { site: false };

export type PublishInput = { vehicleId: string; imageIds: string[]; targets: { provider: string; caption: string }[]; when: string };

export async function publishPost(input: PublishInput): Promise<FormState> {
  const { vehicleId, imageIds, targets, when } = input ?? {};
  if (!isId(vehicleId) || !Array.isArray(imageIds) || !Array.isArray(targets) || typeof when !== "string") return { error: RELOAD };
  if (!imageIds.every(isId) || new Set(imageIds).size !== imageIds.length) return { error: RELOAD };
  const errors: Record<string, string> = {};
  if (imageIds.length === 0) errors.images = "Choose at least one photo";
  if (imageIds.length > 10) errors.images = "Choose at most 10 photos";
  if (targets.length === 0) errors.targets = "Choose at least one platform";

  let overview;
  try {
    overview = await getOverview();
  } catch {
    return { error: "The showroom system is not answering. Please try again in a moment." };
  }
  const seen = new Set<string>();
  const clean: { provider: string; caption: string }[] = [];
  for (const t of targets) {
    const p = overview.providers.find((x) => x.id === t?.provider);
    if (!p || typeof t.caption !== "string" || seen.has(p.id)) return { error: RELOAD };
    seen.add(p.id);
    const name = PLATFORM_NAME[p.id] ?? p.label;
    const caption = t.caption.trim();
    if (!p.available) errors[`caption-${p.id}`] = `${name} is not set up: ${p.status}`;
    else if (p.mode === "api" && !overview.accounts.some((a) => a.provider === p.id && a.status === "connected")) errors[`caption-${p.id}`] = `Connect ${name} first`;
    else if (!caption) errors[`caption-${p.id}`] = "Write the text for this platform";
    else if (caption.length > p.limits.caption) errors[`caption-${p.id}`] = `${name} allows ${p.limits.caption.toLocaleString("en-US")} characters; this has ${caption.length.toLocaleString("en-US")}`;
    else if (p.mode === "api" && imageIds.length > p.limits.images) errors[`caption-${p.id}`] = `${name} takes at most ${p.limits.images} photos`;
    clean.push({ provider: p.id, caption });
  }
  let scheduledAt: string | undefined;
  if (when) {
    const at = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(when) ? new Date(`${when}:00+05:00`) : null;
    if (!at || Number.isNaN(at.getTime())) errors.when = "Choose a date and time";
    else if (at.getTime() < Date.now() + 60_000) errors.when = "Choose a time that has not passed";
    else if (at.getTime() > Date.now() + 60 * 86_400_000) errors.when = "Choose a time within 60 days";
    else scheduledAt = at.toISOString();
  }
  if (Object.keys(errors).length) return { errors };

  let made: { id: string } | null = null;
  const state = await act(
    async ({ access }) => {
      made = await callAs(access, "/social/posts", { method: "POST", body: { vehicleId, imageIds, targets: clean, ...(scheduledAt && { scheduledAt }) } });
      return {};
    },
    DENIED,
    quiet,
  );
  if (state.error || !made) return state;
  redirect(`/staff/social/${(made as { id: string }).id}`);
}

async function jobCall(id: string, step: "retry" | "cancel", message: string): Promise<FormState> {
  if (!isId(id)) return { error: RELOAD };
  return act(
    async ({ access }) => {
      await callAs(access, `/social/jobs/${id}/${step}`, { method: "POST" });
      return { message };
    },
    DENIED,
    quiet,
  );
}

export async function retryJob(id: string) {
  return jobCall(id, "retry", "Sent again.");
}
export async function cancelJob(id: string) {
  return jobCall(id, "cancel", "Cancelled.");
}

/** Staff posted the OLX listing themselves; the address of the listing is the proof. */
export async function markPosted(id: string, url: string): Promise<FormState> {
  if (!isId(id) || typeof url !== "string") return { error: RELOAD };
  const listing = olxListingUrl(url);
  if (!listing) return { errors: { url: "Paste the address of your OLX listing, starting https://www.olx.com.pk/" } };
  return act(
    async ({ access }) => {
      await callAs(access, `/social/jobs/${id}/manual`, { method: "POST", body: { url: listing } });
      return { message: "Marked as posted." };
    },
    DENIED,
    quiet,
  );
}

/** Only in local testing: a pretend platform that publishes nowhere. */
export async function connectTestChannel(): Promise<FormState> {
  return act(
    async ({ access }) => {
      await callAs(access, "/social/accounts/sandbox", { method: "POST" });
      return { message: "Test channel connected." };
    },
    DENIED,
    quiet,
  );
}

export async function disconnectAccount(id: string): Promise<FormState> {
  if (!isId(id)) return { error: RELOAD };
  return act(
    async ({ access }) => {
      await callAs(access, `/social/accounts/${id}`, { method: "DELETE" });
      return { message: "Disconnected." };
    },
    DENIED,
    quiet,
  );
}
