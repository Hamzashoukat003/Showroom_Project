// Staff session cookies. Used by server code and by src/proxy.ts, so nothing here may import next/headers.

export const ACCESS = "staff_access";
export const REFRESH = "staff_refresh";
/** Present when "Keep me signed in" was left off: every cookie then ends with the browser. */
export const BROWSER_ONLY = "staff_browser_only";

/** Limited to /staff, so visitors' requests for public pages never carry a staff token. */
export function cookieOptions(keep: boolean) {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/staff",
    ...(keep && { maxAge: 60 * 60 * 24 * 30 }),
  } as const;
}

/** True within a minute of the token's end. Only decides when to refresh; the API verifies the token. */
export function isEnding(token: string) {
  try {
    const { exp } = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()) as { exp?: number };
    return !exp || exp * 1000 - Date.now() < 60_000;
  } catch {
    return true;
  }
}
