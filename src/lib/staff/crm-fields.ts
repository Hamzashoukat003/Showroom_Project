import { z } from "zod";
import type { Tone } from "@/components/ui/badge";

/* Lead and customer names as the showroom database stores them, with the words staff see. */

export const SOURCES = { website: "Website", whatsapp: "WhatsApp", facebook: "Facebook", instagram: "Instagram", tiktok: "TikTok", olx: "OLX", walk_in: "Walk-in", phone: "Phone call" } as const;
export type Source = keyof typeof SOURCES;

/** The pipeline in order. The last two close a lead. */
export const STATUSES = { new: "New", contacted: "Contacted", interested: "Interested", visit_scheduled: "Visit booked", negotiation: "Negotiation", token_received: "Token received", converted: "Converted", lost: "Lost" } as const;
export type LeadStatus = keyof typeof STATUSES;
export const OPEN: LeadStatus[] = ["new", "contacted", "interested", "visit_scheduled", "negotiation", "token_received"];
export const STATUS_TONE: Record<LeadStatus, Tone> = { new: "gold", contacted: "neutral", interested: "neutral", visit_scheduled: "warn", negotiation: "warn", token_received: "good", converted: "good", lost: "danger" };

export const KINDS = { buy: "Wants to buy", sell: "Wants to sell or trade in", general: "General question" } as const;
/** History entries staff write themselves. The system adds inquiries, status changes and assignments. */
export const NOTE_KINDS = { note: "Note", call: "Call", whatsapp: "WhatsApp", sms: "SMS", email: "Email", visit: "Visit" } as const;
export const FOLLOW_UP_KINDS = { call: "Call", visit: "Showroom visit", whatsapp: "WhatsApp", other: "Other" } as const;

/* ── Dates. The showroom works in Pakistan time, whatever the computer's clock says. */

const TZ = "Asia/Karachi";
export const dayKey = (iso: string | Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(iso));
export const dateTime = (iso: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: TZ }).format(new Date(iso));
export const time = (iso: string) => new Intl.DateTimeFormat("en-GB", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: TZ }).format(new Date(iso));
export const dayName = (key: string) => new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${key}T00:00:00Z`));
export const fullDate = (iso: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: TZ }).format(new Date(iso));

/** A WhatsApp chat link for a Pakistani mobile number written as 03XX XXXXXXX or +92 3XX XXXXXXX. */
export function whatsappChat(phone: string) {
  const d = phone.replace(/\D/g, "");
  const intl = d.startsWith("03") && d.length === 11 ? `92${d.slice(1)}` : d.startsWith("923") && d.length === 12 ? d : null;
  return intl && `https://wa.me/${intl}`;
}

/* ── Checks, the same as the showroom API makes, so mistakes are shown next to the field. */

const optional = (max: number, message: string) => z.string().trim().max(max, message).transform((v) => v || null);
const money = z
  .string()
  .transform((v) => v.replace(/[,\s]/g, ""))
  .refine((v) => v === "" || (/^\d{1,12}$/.test(v) && Number(v) > 0), "Use numbers only, for example 4500000")
  .transform((v) => v || null);

export const customerSchema = z
  .object({
    name: z.string().trim().min(2, "Enter the customer's name").max(100, "Keep the name under 100 letters"),
    phone: z.string().trim().regex(/^\+?[0-9 -]{7,20}$/, "Enter a phone number, for example 0300 1234567"),
    email: z
      .string()
      .trim()
      .refine((v) => v === "" || z.email().safeParse(v).success, "Enter an email address like name@example.com")
      .transform((v) => v || null),
    city: optional(80, "Keep the city under 80 letters"),
    budgetMinPkr: money,
    budgetMaxPkr: money,
    preferences: optional(1000, "Keep this under 1,000 letters"),
  })
  .refine((c) => !c.budgetMinPkr || !c.budgetMaxPkr || Number(c.budgetMaxPkr) >= Number(c.budgetMinPkr), { path: ["budgetMaxPkr"], message: "The highest budget must be at least the lowest" });
export type CustomerInput = z.infer<typeof customerSchema>;

/** The first error for each field, for showing under it. */
export function fieldErrors(e: z.ZodError) {
  const out: Record<string, string> = {};
  for (const i of e.issues) out[String(i.path[0])] ??= i.message;
  return out;
}
