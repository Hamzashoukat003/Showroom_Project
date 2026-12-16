"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { isLive } from "@/lib/data/showroom-api";
import { siteUrl } from "@/lib/site";
import { authReady, LINK_TYPES, localLogin, sendPasswordReset, signIn, signOut, updatePassword, verifyEmailLink, type AuthFailure } from "@/lib/staff/auth-provider";
import { act, type FormState } from "@/lib/staff/act";
import { ROLES, type Role } from "@/lib/staff/roles";
import { callAs, endSession, getAccess, requireStaff, StaffApiError, startSession } from "@/lib/staff/session";


const FAILURE: Record<AuthFailure, string> = {
  invalid: "The email or password is incorrect.",
  unconfirmed: "Confirm your email first. Open the link we sent you, then sign in.",
  "rate-limited": "Too many attempts. Wait a minute and try again.",
  "weak-password": "Choose a stronger password that you have not used here before.",
  unavailable: "Sign-in is not available right now. Please try again in a moment.",
};
const NOT_CONNECTED = "Staff sign-in is not set up on this site yet.";
const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
const isEmail = (v: string) => z.email().safeParse(v).success;
/** Only pages inside the staff area, so a crafted link cannot send someone elsewhere after signing in. */
const safeNext = (v: string) => (/^\/staff(\/[a-z0-9/-]*)?$/i.test(v) && !v.includes("//") ? v : "/staff");

export async function login(_: FormState, form: FormData): Promise<FormState> {
  const email = text(form, "email");
  const password = String(form.get("password") ?? "");
  if (!isLive || !authReady) return { error: NOT_CONNECTED, email };
  if (!isEmail(email) || !password) return { error: "Enter your email and password.", email };

  const r = await signIn(email, password);
  if (!r.ok) return { error: FAILURE[r.reason], email };
  try {
    // The login may belong to another showroom, so membership is checked before a session starts.
    await callAs(r.value.access, "/tenant/me");
  } catch (e) {
    await signOut(r.value.access);
    const denied = e instanceof StaffApiError && (e.status === 403 || e.status === 401);
    return { error: denied ? "This account has no access to this showroom. Ask the owner to add you." : FAILURE.unavailable, email };
  }
  await startSession(r.value, form.get("keep") === "on");
  redirect(safeNext(text(form, "next")));
}

/** The caller then loads the sign-in page. */
export async function logout() {
  const access = await getAccess();
  if (access) await signOut(access);
  await endSession();
}

const resetUrl = () => new URL("/auth/confirm", siteUrl).href;

export async function requestReset(_: FormState, form: FormData): Promise<FormState> {
  const email = text(form, "email");
  if (!isEmail(email)) return { error: "Enter your email address.", email };
  if (!authReady || localLogin) return { error: NOT_CONNECTED, email };
  const r = await sendPasswordReset(email, resetUrl());
  if (!r.ok && (r.reason === "rate-limited" || r.reason === "unavailable")) return { error: FAILURE[r.reason], email };
  // The same answer whether or not the account exists.
  return { message: `If ${email} has an account, a link to choose a new password is on its way.` };
}

/** Uses the one-time link from an invitation or reset email. It can only lead to choosing a password. */
export async function openEmailLink(_: FormState, form: FormData): Promise<FormState> {
  const type = text(form, "type");
  const tokenHash = text(form, "token_hash");
  const session = authReady && !localLogin && LINK_TYPES.includes(type) && tokenHash ? await verifyEmailLink(type, tokenHash) : null;
  if (!session) return { error: "This link has expired or was already used." };
  await startSession(session, false);
  redirect("/staff/password");
}

export async function choosePassword(_: FormState, form: FormData): Promise<FormState> {
  const access = await getAccess();
  if (!access) return { error: "Your link has expired. Ask for a new one." };
  const password = String(form.get("password") ?? "");
  if (password.length < 10) return { error: "Use at least 10 characters." };
  if (password !== String(form.get("again") ?? "")) return { error: "The two passwords are not the same." };
  if (localLogin) return { error: NOT_CONNECTED };
  const r = await updatePassword(access, password);
  if (!r.ok) return { error: r.reason === "invalid" ? "Your link has expired. Ask for a new one." : FAILURE[r.reason] };
  redirect("/staff");
}

// ── Staff and roles. The API accepts these from the owner only; nothing here relies on the page hiding a button. ──

const staffForm = z.object({ userId: z.uuid(), role: z.enum(Object.keys(ROLES) as [Role, ...Role[]]) });

const change = (fn: (access: string) => Promise<FormState>) => act(({ access }) => fn(access), "Only the owner can change staff.");

export async function addStaff(_: FormState, form: FormData): Promise<FormState> {
  const email = text(form, "email");
  const role = staffForm.shape.role.safeParse(form.get("role"));
  if (!isEmail(email) || !role.success) return { error: "Enter a valid email address and choose a role.", email };
  return change(async (access) => {
    const r = await callAs<{ email: string; invited: boolean; tempPassword?: string }>(access, "/tenant/staff", { method: "POST", body: { email, role: role.data } });
    if (r.tempPassword) return { message: `${r.email} was added.`, password: r.tempPassword };
    return { message: r.invited ? `${r.email} was added and will get an email to choose a password.` : `${r.email} was added and can sign in with the password they already have.` };
  });
}

export async function changeRole(_: FormState, form: FormData): Promise<FormState> {
  const d = staffForm.safeParse({ userId: form.get("userId"), role: form.get("role") });
  if (!d.success) return { error: "Please reload the page and try again." };
  return change(async (access) => {
    await callAs(access, `/tenant/staff/${d.data.userId}`, { method: "PATCH", body: { role: d.data.role } });
    return { message: "Role saved." };
  });
}

export async function removeStaff(_: FormState, form: FormData): Promise<FormState> {
  const id = z.uuid().safeParse(form.get("userId"));
  if (!id.success) return { error: "Please reload the page and try again." };
  return change(async (access) => {
    await callAs(access, `/tenant/staff/${id.data}`, { method: "DELETE" });
    return { message: "Removed." };
  });
}

export async function resetStaffPassword(_: FormState, form: FormData): Promise<FormState> {
  const { role } = await requireStaff();
  if (role !== "showroom_owner") return { error: "Only the owner can reset a password." };
  if (localLogin) return { error: NOT_CONNECTED };
  return change(async (access) => {
    // The address comes from the staff list, not from the form, so this cannot email strangers.
    const { staff } = await callAs<{ staff: { userId: string; email: string }[] }>(access, "/tenant/staff");
    const person = staff.find((s) => s.userId === form.get("userId"));
    if (!person) return { error: "Please reload the page and try again." };
    const r = await sendPasswordReset(person.email, resetUrl());
    return r.ok ? { message: `A link to choose a new password was sent to ${person.email}.` } : { error: r.reason === "rate-limited" ? FAILURE["rate-limited"] : "The email could not be sent. Try again later." };
  });
}
