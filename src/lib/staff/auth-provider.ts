/*
 * Sign-in runs on Supabase Auth, the login system the showroom database already uses. All calls are made
 * from the server with the publishable key; the browser never talks to Supabase and the service role key
 * is not used anywhere in this project.
 *
 * STAFF_LOCAL_LOGIN=1 uses the AUTONEX API's development login instead. It is ignored in production.
 */

const url = process.env.SUPABASE_URL?.replace(/\/$/, "") ?? "";
const key = process.env.SUPABASE_PUBLISHABLE_KEY ?? "";
export const localLogin = process.env.STAFF_LOCAL_LOGIN === "1" && process.env.NODE_ENV !== "production";
/** Plain http only for a Supabase running on this computer. */
export const authReady = localLogin || (/^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1)[:/])/.test(`${url}/`) && key.length >= 20);

export type Session = { access: string; refresh?: string };
export type AuthFailure = "invalid" | "unconfirmed" | "rate-limited" | "weak-password" | "unavailable";
type Result<T> = { ok: true; value: T } | { ok: false; reason: AuthFailure };

async function call(path: string, method: string, body?: unknown, token?: string) {
  try {
    const res = await fetch(`${url}/auth/v1${path}`, {
      method,
      headers: { apikey: key, "content-type": "application/json", ...(token && { authorization: `Bearer ${token}` }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    return { ok: res.ok, status: res.status, body: (await res.json().catch(() => null)) as Record<string, unknown> | null };
  } catch {
    return { ok: false, status: 503, body: null };
  }
}
type Reply = Awaited<ReturnType<typeof call>>;

function session(r: Reply): Session | null {
  const { access_token: access, refresh_token: refresh } = r.body ?? {};
  return r.ok && typeof access === "string" && typeof refresh === "string" ? { access, refresh } : null;
}

function reason(r: Reply): AuthFailure {
  const code = String(r.body?.error_code ?? "");
  if (r.status === 429) return "rate-limited";
  if (code === "email_not_confirmed") return "unconfirmed";
  if (code === "weak_password" || code === "same_password") return "weak-password";
  return r.status >= 500 ? "unavailable" : "invalid";
}

export async function signIn(email: string, password: string): Promise<Result<Session>> {
  if (localLogin) return signInLocally(email, password);
  const r = await call("/token?grant_type=password", "POST", { email, password });
  const value = session(r);
  return value ? { ok: true, value } : { ok: false, reason: reason(r) };
}

async function signInLocally(email: string, password: string): Promise<Result<Session>> {
  const res = await fetch(`${process.env.SHOWROOM_API_URL?.replace(/\/$/, "")}/auth/local/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
    cache: "no-store",
  }).catch(() => null);
  if (!res || res.status >= 500 || res.status === 404) return { ok: false, reason: "unavailable" };
  if (!res.ok) return { ok: false, reason: "invalid" };
  return { ok: true, value: { access: ((await res.json()) as { accessToken: string }).accessToken } };
}

/** null: the session is over. "unavailable": try again later, so keep the cookie. */
export async function refreshSession(refresh: string): Promise<Session | null | "unavailable"> {
  const r = await call("/token?grant_type=refresh_token", "POST", { refresh_token: refresh });
  return session(r) ?? (r.status >= 500 || r.status === 429 ? "unavailable" : null);
}

/** Ends this session at Supabase. The cookies are cleared whether or not it answers. */
export async function signOut(access: string) {
  if (!localLogin) await call("/logout?scope=local", "POST", undefined, access);
}

export async function sendPasswordReset(email: string, redirectTo: string): Promise<Result<null>> {
  const r = await call(`/recover?${new URLSearchParams({ redirect_to: redirectTo })}`, "POST", { email });
  return r.ok ? { ok: true, value: null } : { ok: false, reason: reason(r) };
}

/** Link types from Supabase emails that lead to choosing a password. */
export const LINK_TYPES = ["invite", "recovery"];

export async function verifyEmailLink(type: string, tokenHash: string) {
  return session(await call("/verify", "POST", { type, token_hash: tokenHash }));
}

export async function updatePassword(access: string, password: string): Promise<Result<null>> {
  const r = await call("/user", "PUT", { password }, access);
  return r.ok ? { ok: true, value: null } : { ok: false, reason: reason(r) };
}
