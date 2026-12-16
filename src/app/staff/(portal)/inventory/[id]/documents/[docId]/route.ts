import { z } from "zod";
import { callAs, requireStaff, StaffApiError } from "@/lib/staff/session";

/** Opens a private document: a link that lasts five minutes. The API checks the role and records the view. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string; docId: string }> }) {
  const { id, docId } = await params;
  if (!z.uuid().safeParse(id).success || !z.uuid().safeParse(docId).success) return new Response("Not found", { status: 404 });
  const { access } = await requireStaff();
  try {
    const { url } = await callAs<{ url: string }>(access, `/stock/vehicles/${id}/documents/${docId}/url`);
    return new Response(null, { status: 303, headers: { location: url, "cache-control": "no-store" } });
  } catch (e) {
    if (!(e instanceof StaffApiError)) throw e;
    return new Response(e.status === 403 ? "Your role cannot open documents." : e.message, { status: e.status });
  }
}
