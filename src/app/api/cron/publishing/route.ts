import { timingSafeEqual } from "node:crypto";
import { runDuePublishing } from "@/server/api";

/*
 * Publishes social posts that are due. Vercel Cron calls this with "Authorization: Bearer <CRON_SECRET>"
 * (see vercel.json). Without a secret of at least 16 characters, or with a wrong one, it answers 404.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET ?? "";
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  if (secret.length < 16 || given.length !== expected.length || !timingSafeEqual(given, expected)) return new Response("Not found", { status: 404 });
  return Response.json(await runDuePublishing(), { headers: { "cache-control": "no-store" } });
}
