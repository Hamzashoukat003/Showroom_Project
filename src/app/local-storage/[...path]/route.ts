import { readLocal } from "@/server/storage";

/*
 * Development only (STORAGE_DRIVER=local): photos and signed document links from a folder on this computer,
 * standing in for Supabase Storage. Answers 404 everywhere else, including every production build.
 *   /local-storage/public/vehicle-media/<path>
 *   /local-storage/sign/vehicle-documents/<path>?exp=…&sig=…
 */
export async function GET(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const [kind, bucket, ...rest] = (await params).path.map(decodeURIComponent);
  const q = new URL(req.url).searchParams;
  const file = kind === "public" || kind === "sign" ? await readLocal(kind, bucket ?? "", rest.join("/"), q.get("exp"), q.get("sig")) : null;
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(file.body), { headers: { "content-type": file.type, "cache-control": file.cache, "x-content-type-options": "nosniff" } });
}
