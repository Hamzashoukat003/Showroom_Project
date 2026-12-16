import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import { siteUrl } from "@/lib/site";
import { callAs, requireStaff, StaffApiError } from "./session";

/*
 * Social publishing, read from the showroom API as the signed-in person. Only the owner and general managers
 * may use it; the API checks that on every request. Platform access tokens stay encrypted inside the showroom
 * system and never reach this site, let alone the browser.
 */

export type Platform = { id: string; label: string; mode: "api" | "manual"; available: boolean; status: string; limits: { caption: number; images: number; clickableLinks: boolean } };
export type SocialAccount = { id: string; provider: string; externalAccountId: string; displayName: string | null; status: string; tokenExpiresAt: string | null; lastError: string | null; connectedAt: string };
export type Overview = { providers: Platform[]; accounts: SocialAccount[] };
export type Compose = {
  vehicle: { id: string; status: string; name: string; askingPricePkr: string | null };
  link: string;
  images: { id: string; path: string; thumbPath: string | null; isCover: boolean }[];
  targets: (Platform & { connected: boolean; caption: string })[];
};
export type JobLog = { event: string; detail: Record<string, unknown>; at: string };
export type Job = {
  id: string;
  provider: string;
  label: string;
  status: string;
  caption: string;
  scheduledAt: string;
  attempts: number;
  maxAttempts: number;
  nextAttemptAt: string | null;
  externalId: string | null;
  externalUrl: string | null;
  publishedManually: boolean;
  lastError: string | null;
  publishedAt: string | null;
  accountName: string | null;
  logs: JobLog[];
};
export type Post = { id: string; createdAt: string; vehicle: { id: string; status: string; name: string; price: string | null }; link: string; images: { id: string; path: string; thumbPath: string | null }[]; jobs: Job[] };
export type PostRow = { id: string; createdAt: string; vehicleId: string; vehicleName: string; thumbPath: string | null; jobs: { id: string; provider: string; status: string; scheduledAt: string; externalUrl: string | null }[] | null };

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

async function ask<T>(path: string) {
  const { access } = await requireStaff();
  return callAs<T>(access, path);
}
async function one<T>(id: string, path: string) {
  if (!UUID.test(id)) notFound();
  try {
    return await ask<T>(path);
  } catch (e) {
    if (e instanceof StaffApiError && e.status === 404) notFound();
    throw e;
  }
}

/**
 * The API links to the car on the showroom's address as AUTONEX knows it. Posts should send buyers to this
 * website, which opens /cars/<id> as well, so the address is swapped for this site's.
 */
function ourLink<T extends { link: string }>(data: T, carId: string) {
  const link = `${siteUrl.replace(/\/$/, "")}/cars/${carId}`;
  const swap = (s: string) => (data.link ? s.split(data.link).join(link) : s);
  return { data: { ...data, link }, swap };
}

export const getOverview = cache(() => ask<Overview>("/social/overview"));
export const getPosts = () => ask<PostRow[]>("/social/posts");

export async function getCompose(vehicleId: string) {
  const raw = await one<Compose>(vehicleId, `/social/compose/${vehicleId}`);
  const { data, swap } = ourLink(raw, vehicleId);
  return { ...data, targets: data.targets.map((t) => ({ ...t, caption: swap(t.caption) })) };
}

export const getPost = cache(async (id: string) => {
  const raw = await one<Post>(id, `/social/posts/${id}`);
  return ourLink(raw, raw.vehicle.id).data;
});
