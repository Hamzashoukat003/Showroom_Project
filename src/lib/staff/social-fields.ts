import type { Tone } from "@/components/ui/badge";

/* Social publishing as the showroom API stores it, with the words staff see. */

export const JOB_STATUS: Record<string, { label: string; tone: Tone }> = {
  draft: { label: "Draft", tone: "neutral" },
  pending: { label: "Ready to publish", tone: "warn" },
  processing: { label: "Publishing", tone: "warn" },
  published: { label: "Published", tone: "good" },
  failed: { label: "Failed", tone: "danger" },
  cancelled: { label: "Cancelled", tone: "neutral" },
  manual_action_required: { label: "Waiting for you to post", tone: "gold" },
};
export const jobStatus = (s: string, scheduledAt?: string | null) =>
  s === "pending" && scheduledAt && Date.parse(scheduledAt) > Date.now() + 60_000 ? { label: "Scheduled", tone: "neutral" as Tone } : (JOB_STATUS[s] ?? { label: s, tone: "neutral" as Tone });

/** Short names for the platforms. The API's own labels are longer. */
export const PLATFORM_NAME: Record<string, string> = { facebook: "Facebook", instagram: "Instagram", tiktok: "TikTok", x: "X", olx: "OLX Pakistan", sandbox: "Test channel" };

/** The order platforms are offered in: the three the showroom asked for first. */
export const PLATFORM_ORDER = ["instagram", "facebook", "olx", "tiktok", "x", "sandbox"];

/** Where staff post by hand. Opened in a new tab; nothing is sent to these sites by us. */
export const MANUAL_POST_URL: Record<string, string> = { olx: "https://www.olx.com.pk/post", marketplace: "https://www.facebook.com/marketplace/create/vehicle" };

/** An OLX listing address that staff paste back after posting it themselves. */
export function olxListingUrl(v: string) {
  try {
    const u = new URL(v.trim());
    return u.protocol === "https:" && (u.hostname === "olx.com.pk" || u.hostname.endsWith(".olx.com.pk")) && u.href.length <= 1000 ? u.href : null;
  } catch {
    return null;
  }
}
