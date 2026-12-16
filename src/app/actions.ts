"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { isLive, sendInquiry, type InquiryBody } from "@/lib/data/showroom-api";
import { fieldErrors, inquirySchemas, type InquiryKind, type SellInquiry } from "@/lib/inquiry";

export type InquiryResult =
  | { status: "saved" }
  /** No live showroom is connected, so nothing was stored */
  | { status: "not-connected" }
  | { status: "invalid"; errors: Record<string, string> }
  | { status: "failed"; message: string };

const failed = (message: string): InquiryResult => ({ status: "failed", message });

/** Public endpoint: everything in `input` is untrusted, so it is checked again here. */
export async function submitInquiry(kind: InquiryKind, input: Record<string, unknown>, vehicleId?: string): Promise<InquiryResult> {
  const schema = Object.hasOwn(inquirySchemas, kind) ? inquirySchemas[kind] : null;
  const parsed = schema?.safeParse(input);
  if (!parsed) return failed("Please reload the page and try again.");
  if (!parsed.success) return { status: "invalid", errors: fieldErrors(parsed.error) };
  if (!isLive) return { status: "not-connected" };

  const d = parsed.data;
  const body: InquiryBody = { kind: kind === "sell" ? "sell_your_car" : kind, name: d.name, phone: d.phone, message: d.message || undefined, website: d.website || undefined };
  if (kind === "vehicle") {
    const id = z.uuid().safeParse(vehicleId);
    if (!id.success) return failed("Please reload the page and try again.");
    body.vehicleId = id.data;
  }
  if (kind === "sell") {
    const s = d as SellInquiry;
    body.details = { make: s.make, model: s.model, year: Number(s.year), mileageKm: Number(s.mileage), ...(s.price && { expectedPricePkr: s.price }) };
  }

  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip");
  let status: number;
  try {
    status = await sendInquiry(body, ip);
  } catch (e) {
    console.error("Inquiry not saved:", e instanceof Error ? e.message : "unknown error");
    return failed("We could not save your message. Please try again, or send it on WhatsApp.");
  }
  if (status === 201) return { status: "saved" };
  if (status === 404) return failed("This car is no longer listed. Send us a message from the contact page instead.");
  if (status === 429) return failed("You have sent several messages already. Please use WhatsApp, or try again later.");
  console.error(`Inquiry not saved: API returned ${status}`);
  return failed("We could not save your message. Please try again, or send it on WhatsApp.");
}
