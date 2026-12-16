// Staff area only. Sends signed-out people to the sign-in page and swaps an ending token for a new one.
// It does not decide who may see what: requireStaff() and the showroom API do that on every request.
import { NextResponse, type NextRequest } from "next/server";
import { localLogin, refreshSession } from "@/lib/staff/auth-provider";
import { ACCESS, BROWSER_ONLY, REFRESH, cookieOptions, isEnding } from "@/lib/staff/cookies";

const OPEN = ["/staff/login", "/staff/forgot-password"];

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (OPEN.includes(pathname)) return NextResponse.next();

  const access = req.cookies.get(ACCESS)?.value;
  if (access && !isEnding(access)) return NextResponse.next();

  const refresh = req.cookies.get(REFRESH)?.value;
  const renewed = refresh && !localLogin ? await refreshSession(refresh) : null;
  if (renewed === "unavailable") return NextResponse.next();
  if (!renewed) {
    const url = new URL("/staff/login", req.url);
    if (pathname !== "/staff") url.searchParams.set("next", pathname);
    if (access) url.searchParams.set("why", "ended");
    return NextResponse.redirect(url);
  }

  const options = cookieOptions(!req.cookies.has(BROWSER_ONLY));
  const tokens = [[ACCESS, renewed.access], [REFRESH, renewed.refresh ?? ""]] as const;
  // The page being rendered must see the new token too, not only the browser.
  for (const [name, value] of tokens) req.cookies.set(name, value);
  const res = NextResponse.next({ request: { headers: req.headers } });
  for (const [name, value] of tokens) res.cookies.set(name, value, options);
  return res;
}

export const config = { matcher: "/staff/:path*" };
