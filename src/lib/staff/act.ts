import "server-only";
import { refresh, updateTag } from "next/cache";
import { SHOWROOM_TAG } from "@/lib/data/showroom-api";
import { requireStaff, StaffApiError, type Staff } from "./session";

/**
 * `at` changes with every answer, so a form can tell a new result from the previous one.
 * `go` is the staff page to open next. Use it instead of redirect(): on Vercel, Next.js streams the next page
 * through the action's own answer, and that stream often never finished, so signing in and saving hung.
 */
export type FormState = { go?: string; error?: string; message?: string; errors?: Record<string, string>; email?: string; password?: string; at?: number };

/**
 * Runs a change as the signed-in person, then shows the result here and on the website.
 * A refusal from the API becomes a message; `denied` is said when the role does not allow the change.
 * Pass `site: false` for changes the website never shows, such as leads: only the open page is refreshed.
 */
export async function act(fn: (staff: Staff) => Promise<FormState>, denied = "Your role does not allow this.", { site = true } = {}): Promise<FormState> {
  const staff = await requireStaff();
  try {
    const state = await fn(staff);
    if (!state.error && !state.errors) {
      if (site) updateTag(SHOWROOM_TAG);
      else refresh();
    }
    return { ...state, at: Date.now() };
  } catch (e) {
    if (!(e instanceof StaffApiError)) throw e;
    return { error: e.status === 403 ? denied : e.message, at: Date.now() };
  }
}
