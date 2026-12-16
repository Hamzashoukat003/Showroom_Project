import "server-only";
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { SignJWT } from "jose";
import { db } from "./db";
import { UnauthorizedException } from "./http";

/*
 * DEVELOPMENT ONLY: a stand-in for Supabase Auth on a practice database. Off unless STAFF_LOCAL_LOGIN=1,
 * SUPABASE_JWT_SECRET is set and this is not a production build.
 */

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, 32);
  return `scrypt$${salt.toString("base64")}$${hash.toString("base64")}`;
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algo, saltB64, hashB64] = stored.split("$");
  if (algo !== "scrypt" || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, "base64");
  const actual = await scryptAsync(password, Buffer.from(saltB64, "base64"), expected.length);
  return timingSafeEqual(actual, expected);
}

/** Only with a database on this computer, and never on Vercel, whatever else is set. */
export function localAuthEnabled(): boolean {
  const localDb = /@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL ?? "");
  return process.env.STAFF_LOCAL_LOGIN === "1" && !!process.env.SUPABASE_JWT_SECRET && localDb && !process.env.VERCEL;
}

// Same cost for unknown emails, so timing does not reveal which accounts exist.
const DUMMY_HASH = "scrypt$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";

/** Returns an access token with the same claims Supabase Auth issues. */
export async function localLogin(email: string, password: string) {
  if (!localAuthEnabled()) throw new UnauthorizedException();
  const { rows } = await db.system<{ id: string; encrypted_password: string | null }>("select id, encrypted_password from auth.users where lower(email) = lower($1)", [email]);
  const user = rows[0];
  const ok = await verifyPassword(password, user?.encrypted_password ?? DUMMY_HASH);
  if (!user || !ok) throw new UnauthorizedException("Email or password is incorrect");
  return new SignJWT({ role: "authenticated", email: email.toLowerCase() })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setAudience("authenticated")
    .setIssuer("gulf-motors-local")
    .setIssuedAt()
    .setExpirationTime("3600s")
    .sign(new TextEncoder().encode(process.env.SUPABASE_JWT_SECRET));
}
