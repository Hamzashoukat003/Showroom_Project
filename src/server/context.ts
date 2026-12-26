import "server-only";
import { createRemoteJWKSet, jwtVerify, type JWTPayload, type JWTVerifyGetKey } from "jose";
import { cache } from "react";
import { db } from "./db";
import { ForbiddenException, NotFoundException, UnauthorizedException } from "./http";
import type { Role } from "./shared";

/*
 * Who is asking. This site serves one showroom: the active row in `tenants` whose slug is SHOWROOM_SLUG
 * (default "gulf-motors"). A person may act only if they are on that showroom's staff, and only within
 * their role; the database's row-level security checks the same again.
 */

export interface Tenant {
  id: string;
  slug: string;
  name: string;
}

export interface TenantContext {
  userId: string;
  tenant: Tenant;
  role: Role;
  branchId: string | null;
}

const slug = () => process.env.SHOWROOM_SLUG || "gulf-motors";

/** The showroom, or null if it is not registered and active. One indexed row, read on each request. */
const getShowroom = cache(async (): Promise<Tenant | null> => {
  const { rows } = await db.system<Tenant>("select id, slug, name from public.tenants where slug = $1 and status = 'active'", [slug()]);
  return rows[0] ?? null;
});

export function showroom(): Promise<Tenant | null> {
  return getShowroom();
}

let jwks: JWTVerifyGetKey | null = null;

/** Verifies a Supabase access token and returns the person's id. */
export async function verifyToken(token: string): Promise<string> {
  const secret = process.env.SUPABASE_JWT_SECRET;
  const opts = { audience: "authenticated" };
  try {
    let payload: JWTPayload;
    if (secret) ({ payload } = await jwtVerify(token, new TextEncoder().encode(secret), { ...opts, algorithms: ["HS256"] }));
    else {
      const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
      if (!url) throw new Error("SUPABASE_URL is not set");
      jwks ??= createRemoteJWKSet(new URL(`${url}/auth/v1/.well-known/jwks.json`));
      ({ payload } = await jwtVerify(token, jwks, opts));
    }
    if (!payload.sub) throw new Error("Token has no subject");
    return payload.sub;
  } catch {
    throw new UnauthorizedException();
  }
}

/** The signed-in staff member, or an error: 401 not signed in, 404 no showroom, 403 not on the staff or wrong role. */
const getMember = cache(async (token: string): Promise<TenantContext> => {
  const userId = await verifyToken(token);
  const tenant = await showroom();
  if (!tenant) throw new NotFoundException("Showroom not found");
  const { rows } = await db.system<{ role: Role; branch_id: string | null }>("select role, branch_id from public.memberships where tenant_id = $1 and user_id = $2", [tenant.id, userId]);
  const m = rows[0];
  if (!m) throw new ForbiddenException();
  return { userId, tenant, role: m.role, branchId: m.branch_id };
});

export async function memberContext(token: string | null, roles?: readonly Role[]): Promise<TenantContext> {
  if (!token) throw new UnauthorizedException();
  const ctx = await getMember(token);
  if (roles && !roles.includes(ctx.role)) throw new ForbiddenException();
  return ctx;
}
