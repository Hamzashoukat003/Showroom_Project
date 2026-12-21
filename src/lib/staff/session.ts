import "server-only";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { showroomRequest } from "@/lib/data/showroom-api";
import type { Session } from "./auth-provider";
import { ACCESS, BROWSER_ONLY, REFRESH, cookieOptions } from "./cookies";
import type { Role } from "./roles";

export class StaffApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Calls the showroom API as one person. Never cached: the answer depends on who is asking. */
export async function callAs<T>(access: string, path: string, init?: { method: string; body?: unknown }): Promise<T> {
  // Next.js prepares staff pages in the background and drops them part way. Stop here, so that never starts
  // database work nobody waits for: it left transactions open and blocked the next sign-in.
  await io();
  let res: Response;
  try {
    res = await showroomRequest(path, {
      method: init?.method,
      body: init?.body === undefined || init.body instanceof FormData ? init?.body : JSON.stringify(init.body),
      headers: { authorization: `Bearer ${access}` },
    });
  } catch {
    throw new StaffApiError(503, "The showroom system is not answering. Please try again in a moment.");
  }
  const body = (await res.json().catch(() => null)) as { message?: string | string[] } | null;
  if (!res.ok) throw new StaffApiError(res.status, [body?.message ?? "Something went wrong."].flat()[0]);
  return body as T;
}

export const getAccess = async () => (await cookies()).get(ACCESS)?.value ?? null;

export async function startSession(s: Session, keep: boolean) {
  const jar = await cookies();
  jar.set(ACCESS, s.access, cookieOptions(keep));
  if (s.refresh) jar.set(REFRESH, s.refresh, cookieOptions(keep));
  else jar.set(REFRESH, "", { ...cookieOptions(false), maxAge: 0 });
  jar.set(BROWSER_ONLY, "1", keep ? { ...cookieOptions(false), maxAge: 0 } : cookieOptions(false));
}

export async function endSession() {
  const jar = await cookies();
  // delete() alone would target path "/", where these cookies do not live.
  for (const name of [ACCESS, REFRESH, BROWSER_ONLY]) jar.set(name, "", { ...cookieOptions(false), maxAge: 0 });
}

export type Staff = { access: string; userId: string; email: string; role: Role; showroom: string };

/**
 * The signed-in member of this showroom. Every staff page and action calls this where it reads or changes
 * data, because a check in the layout alone would not protect a page. Sends anyone else to the sign-in page.
 */
export const requireStaff = cache(async (): Promise<Staff> => {
  const access = await getAccess();
  if (!access) redirect("/staff/login");
  try {
    const [ctx, me] = await Promise.all([
      callAs<{ role: Role; tenant: { name: string } }>(access, "/tenant/me"),
      callAs<{ userId: string; email: string | null }>(access, "/me"),
    ]);
    return { access, userId: me.userId, email: me.email ?? "", role: ctx.role, showroom: ctx.tenant.name };
  } catch (e) {
    if (e instanceof StaffApiError && e.status === 401) redirect("/staff/login?why=ended");
    // Removed from the staff while signed in, or the showroom is suspended.
    if (e instanceof StaffApiError && (e.status === 403 || e.status === 404)) redirect("/staff/login?why=no-access");
    throw e;
  }
});
