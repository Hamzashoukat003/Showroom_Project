import "server-only";
import { attachDatabasePool } from "@vercel/functions";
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
    pool = new Pool({
      connectionString,
      max: 8,
      ssl: local ? undefined : { rejectUnauthorized: false },
      idleTimeoutMillis: 5_000,
      keepAlive: true,
      // Without these limits one dead connection makes every later request wait for ever.
      connectionTimeoutMillis: 8_000,
      query_timeout: 12_000,
    });
    // A connection dropped while idle is simply replaced. Unhandled, this event would stop the server.
    pool.on("error", (e) => console.error("Idle database connection dropped:", e.message));
    // Lets Vercel pause the server only after idle connections have closed.
    attachDatabasePool(pool);
  }
  return pool;
}

async function tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await getPool().connect();
  let broken = false;
  try {
    await c.query("begin");
    const result = await fn(c);
    await c.query("commit");
    return result;
  } catch (e) {
    await c.query("rollback").catch(() => {
      broken = true;
    });
    throw e;
  } finally {
    c.release(broken); // A connection that cannot roll back is thrown away, not reused.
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
