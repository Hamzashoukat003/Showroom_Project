import "server-only";
import { notFound } from "next/navigation";

/**
 * Allows the sample admin screens in development only, unless ENABLE_ADMIN_PREVIEW=1.
 * Call it wherever confidential data is read, not just in a layout: Next.js renders a page alongside
 * its layout, so a layout-only check returns 404 but still sends the page's data in the response.
 */
export function requirePreview() {
  if (process.env.NODE_ENV === "production" && process.env.ENABLE_ADMIN_PREVIEW !== "1") notFound();
}
