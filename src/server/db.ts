import "server-only";
import { Pool, type PoolClient, type QueryResultRow } from "pg";

/*
 * The showroom's own Supabase Postgres. DATABASE_URL is a server-only secret (Supabase → Connect →
 * Transaction pooler). Staff requests run as Supabase's `authenticated` role with the person's id, so the
 * database's row-level security applies on top of the role checks in this code.
 */

let pool: Pool | null = null;
function getPool() {
  if (!pool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error("DATABASE_URL is not set");
    const local = /@(localhost|127\.0\.0\.1)[:/]/.test(connectionString);
    pool = new Pool({ connectionString, max: 5, ssl: local ? undefined : { rejectUnauthorized: false }, idleTimeoutMillis: 10_000 });
  }
  return pool;
}

async function tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await getPool().connect();
  try {
    await c.query("begin");
    const result = await fn(c);
    await c.query("commit");
    return result;
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

export class Db {
  /** Trusted query that BYPASSES row-level security. Only for lookups before a person is known, and public pages. */
  system<T extends QueryResultRow>(sql: string, params: unknown[] = []) {
    return getPool().query<T>(sql, params);
  }

  /** A transaction as the signed-in person, so row-level security applies. */
  asUser<T>(userId: string, fn: (c: PoolClient) => Promise<T>): Promise<T> {
    return tx(async (c) => {
      await c.query("set local role authenticated");
      await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: userId, role: "authenticated" })]);
      return fn(c);
    });
  }

  /** Trusted transaction that BYPASSES row-level security. Callers check permission first. */
  systemTx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
    return tx(fn);
  }
}

export const db = new Db();
