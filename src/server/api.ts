import "server-only";
import type { z } from "zod";
import { type Tenant, type TenantContext, memberContext, showroom, verifyToken } from "./context";
import { CrmService } from "./crm";
import { db } from "./db";
import { FinanceService } from "./finance";
import { BadRequestException, HttpException, NotFoundException, PayloadTooLargeException } from "./http";
import { InspectionService } from "./inspection";
import { MediaService } from "./media";
import { PublicSiteService } from "./public-site";
import * as S from "./schemas";
import { CRM_ROLES, EXPENSE_ROLES, FINANCE_ROLES, MAX_UPLOAD_BYTES, type Role, SALES_AREA_ROLES } from "./shared";
import { SocialService } from "./social";
import { StaffService } from "./staff";
import { createStorage } from "./storage";
import { DOC_ROLES, EDIT_ROLES, VehiclesService } from "./vehicles";

/*
 * The showroom's server, answering the same paths the AUTONEX API did, inside this website. Nothing here
 * is reachable from the browser: pages and server actions call `serve()` directly. Each route says who may
 * call it; the services then check again row by row, and so does the database.
 */

const storage = createStorage();
const vehicles = new VehiclesService(db, storage);
const media = new MediaService(db, storage);
const inspection = new InspectionService(db);
const crm = new CrmService(db);
const finance = new FinanceService(db);
const social = new SocialService(db);
const staff = new StaffService(db);
const site = new PublicSiteService(db);

type Upload = { buffer: Buffer; size: number; originalname: string; mimetype: string };
/** What a route is given. Member routes use ctx, public routes tenant, and `/me` userId only. */
type In = { p: string[]; query: Record<string, string>; body: unknown; form: FormData | null; ip: string; ctx: TenantContext; tenant: Tenant; userId: string };
type Route = { method: string; path: RegExp; roles?: readonly Role[] | "member"; public?: true; user?: true; status?: number; run: (i: In) => Promise<unknown> };

const ID = "([0-9a-fA-F-]{36})";
const r = (pattern: string) => new RegExp(`^${pattern.replaceAll(":id", ID)}$`);

/** Parses a request body or query; refusals read like the API's. */
function check<T extends z.ZodType>(schema: T, value: unknown): z.infer<T> {
  const res = schema.safeParse(value ?? {});
  if (res.success) return res.data;
  const issue = res.error.issues[0];
  const field = issue?.path.join(".");
  throw new BadRequestException(field ? `${field}: ${issue.message}` : (issue?.message ?? "Invalid request"));
}

function isUuid(s: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
}

async function fileFrom(form: FormData | null): Promise<Upload | undefined> {
  const f = form?.get("file");
  if (!(f instanceof File)) return undefined;
  if (f.size > MAX_UPLOAD_BYTES) throw new PayloadTooLargeException("File too large");
  return { buffer: Buffer.from(await f.arrayBuffer()), size: f.size, originalname: f.name, mimetype: f.type };
}
const fields = (form: FormData | null) => Object.fromEntries([...(form?.entries() ?? [])].filter(([k, v]) => k !== "file" && typeof v === "string"));

const MANAGERS: Role[] = ["showroom_owner", "manager"];
const INSPECT_ROLES: Role[] = ["showroom_owner", "manager", "inspection_officer"];

const routes: Route[] = [
  // ── Who am I ──
  { method: "GET", path: r("/me"), user: true, run: async ({ userId }) => {
    const { rows } = await db.system<{ email: string | null }>("select email from auth.users where id = $1", [userId]);
    return { userId, email: rows[0]?.email ?? null };
  } },
  { method: "GET", path: r("/tenant/me"), roles: "member", run: async ({ ctx }) => ({ tenant: ctx.tenant, role: ctx.role, branchId: ctx.branchId }) },
  { method: "GET", path: r("/session"), roles: "member", run: async ({ ctx }) => {
    const { rows } = await db.system<{ email: string | null }>("select email from auth.users where id = $1", [ctx.userId]);
    return { userId: ctx.userId, email: rows[0]?.email ?? null, tenant: ctx.tenant, role: ctx.role, branchId: ctx.branchId };
  } },

  // ── Staff ──
  { method: "GET", path: r("/tenant/staff"), roles: MANAGERS, run: ({ ctx }) => staff.list(ctx) },
  { method: "POST", path: r("/tenant/staff"), roles: ["showroom_owner"], status: 201, run: ({ ctx, body }) => staff.add(ctx, check(S.AddStaff, body) as never) },
  { method: "PATCH", path: r("/tenant/staff/:id"), roles: ["showroom_owner"], run: ({ ctx, p, body }) => staff.changeRole(ctx, p[0], check(S.ChangeRole, body) as never) },
  { method: "DELETE", path: r("/tenant/staff/:id"), roles: ["showroom_owner"], status: 204, run: ({ ctx, p }) => staff.remove(ctx, p[0]) },

  // ── Stock ──
  { method: "GET", path: r("/stock/vehicles"), roles: "member", run: ({ ctx, query }) => vehicles.list(ctx, check(S.VehicleList, query) as never) },
  { method: "POST", path: r("/stock/vehicles"), roles: EDIT_ROLES, status: 201, run: ({ ctx, body }) => vehicles.create(ctx, check(S.CreateVehicle, body) as never) },
  { method: "GET", path: r("/stock/vehicles/:id"), roles: "member", run: ({ ctx, p }) => vehicles.get(ctx, p[0]) },
  { method: "PATCH", path: r("/stock/vehicles/:id"), roles: EDIT_ROLES, run: ({ ctx, p, body }) => vehicles.update(ctx, p[0], check(S.UpdateVehicle, body) as never) },
  { method: "POST", path: r("/stock/vehicles/:id/status"), roles: EDIT_ROLES, run: ({ ctx, p, body }) => vehicles.setStatus(ctx, p[0], check(S.VehicleStatus, body).status) },
  { method: "DELETE", path: r("/stock/vehicles/:id"), roles: MANAGERS, status: 204, run: ({ ctx, p }) => vehicles.remove(ctx, p[0]) },

  { method: "POST", path: r("/stock/vehicles/:id/images"), roles: [...EDIT_ROLES, "inspection_officer"], status: 201, run: async ({ ctx, p, form }) => {
    const file = await fileFrom(form);
    const meta = check(S.ImageMeta, fields(form));
    // Inspection officers may add inspection photos only.
    if (ctx.role === "inspection_officer" && meta.kind !== "inspection") throw new BadRequestException("Inspection officers can upload inspection photos only");
    return media.addImage(ctx, p[0], file, meta as never);
  } },
  { method: "PUT", path: r("/stock/vehicles/:id/images/order"), roles: EDIT_ROLES, run: ({ ctx, p, body }) => media.order(ctx, p[0], check(S.ImageOrder, body).ids) },
  { method: "POST", path: r("/stock/vehicles/:id/images/:id/cover"), roles: EDIT_ROLES, run: ({ ctx, p }) => media.setCover(ctx, p[0], p[1]) },
  { method: "DELETE", path: r("/stock/vehicles/:id/images/:id"), roles: EDIT_ROLES, status: 204, run: ({ ctx, p }) => media.removeImage(ctx, p[0], p[1]) },
  { method: "POST", path: r("/stock/vehicles/:id/documents"), roles: EDIT_ROLES, status: 201, run: async ({ ctx, p, form }) => {
    const file = await fileFrom(form);
    return media.addDocument(ctx, p[0], file, check(S.DocumentMeta, fields(form)).kind as never);
  } },
  { method: "GET", path: r("/stock/vehicles/:id/documents/:id/url"), roles: DOC_ROLES, run: ({ ctx, p }) => media.documentUrl(ctx, p[0], p[1]) },
  { method: "DELETE", path: r("/stock/vehicles/:id/documents/:id"), roles: EDIT_ROLES, status: 204, run: ({ ctx, p }) => media.removeDocument(ctx, p[0], p[1]) },

  { method: "GET", path: r("/stock/vehicles/:id/inspection"), roles: "member", run: ({ ctx, p }) => inspection.get(ctx, p[0]) },
  { method: "POST", path: r("/stock/vehicles/:id/inspection"), roles: INSPECT_ROLES, status: 201, run: ({ ctx, p }) => inspection.start(ctx, p[0]) },
  { method: "PUT", path: r("/stock/vehicles/:id/inspection"), roles: INSPECT_ROLES, run: ({ ctx, p, body }) => inspection.save(ctx, p[0], check(S.SaveInspection, body) as never) },
  { method: "POST", path: r("/stock/vehicles/:id/inspection/approve"), roles: INSPECT_ROLES, run: ({ ctx, p }) => inspection.approve(ctx, p[0]) },
  { method: "DELETE", path: r("/stock/vehicles/:id/inspection"), roles: INSPECT_ROLES, status: 204, run: ({ ctx, p }) => inspection.discard(ctx, p[0]) },

  // ── Customers and leads ──
  { method: "GET", path: r("/crm/staff"), roles: CRM_ROLES, run: ({ ctx }) => crm.staff(ctx) },
  { method: "GET", path: r("/crm/vehicle-options"), roles: CRM_ROLES, run: ({ ctx }) => crm.vehicleOptions(ctx) },
  { method: "GET", path: r("/crm/leads"), roles: CRM_ROLES, run: ({ ctx, query }) => crm.listLeads(ctx, check(S.LeadList, query) as never) },
  { method: "POST", path: r("/crm/leads"), roles: CRM_ROLES, status: 201, run: ({ ctx, body }) => crm.createLead(ctx, check(S.CreateLead, body) as never) },
  { method: "GET", path: r("/crm/leads/:id"), roles: CRM_ROLES, run: ({ ctx, p }) => crm.getLead(ctx, p[0]) },
  { method: "PATCH", path: r("/crm/leads/:id"), roles: CRM_ROLES, run: ({ ctx, p, body }) => crm.updateLead(ctx, p[0], check(S.UpdateLead, body) as never) },
  { method: "POST", path: r("/crm/leads/:id/activities"), roles: CRM_ROLES, status: 201, run: ({ ctx, p, body }) => crm.addActivity(ctx, p[0], check(S.Activity, body) as never) },
  { method: "POST", path: r("/crm/leads/:id/follow-ups"), roles: CRM_ROLES, status: 201, run: ({ ctx, p, body }) => crm.addFollowUp(ctx, p[0], check(S.FollowUp, body) as never) },
  { method: "POST", path: r("/crm/follow-ups/:id/complete"), roles: CRM_ROLES, run: ({ ctx, p, body }) => crm.completeFollowUp(ctx, p[0], check(S.CompleteFollowUp, body) as never) },
  { method: "GET", path: r("/crm/follow-ups"), roles: CRM_ROLES, run: ({ ctx, query }) => crm.agenda(ctx, query.scope === "all" ? "all" : "mine") },
  { method: "GET", path: r("/crm/customers"), roles: CRM_ROLES, run: ({ ctx, query }) => {
    const page = Math.min(500, Math.max(1, Number.parseInt(query.page ?? "1", 10) || 1));
    return crm.listCustomers(ctx, query.q?.slice(0, 60) || undefined, page);
  } },
  { method: "GET", path: r("/crm/customers/:id"), roles: CRM_ROLES, run: ({ ctx, p }) => crm.getCustomer(ctx, p[0]) },
  { method: "PATCH", path: r("/crm/customers/:id"), roles: CRM_ROLES, run: ({ ctx, p, body }) => crm.updateCustomer(ctx, p[0], check(S.UpdateCustomer, body) as never) },
  { method: "GET", path: r("/crm/report"), roles: MANAGERS, run: ({ ctx, query }) => crm.report(ctx, check(S.Period, query)) },

  // ── Sales and money ──
  { method: "GET", path: r("/finance/sale-options"), roles: SALES_AREA_ROLES, run: ({ ctx }) => finance.saleOptions(ctx) },
  { method: "GET", path: r("/finance/sales"), roles: SALES_AREA_ROLES, run: ({ ctx, query }) => finance.listSales(ctx, check(S.SaleList, query) as never) },
  { method: "POST", path: r("/finance/sales"), roles: SALES_AREA_ROLES, status: 201, run: ({ ctx, body }) => finance.createSale(ctx, check(S.CreateSale, body) as never) },
  { method: "GET", path: r("/finance/sales/:id"), roles: SALES_AREA_ROLES, run: ({ ctx, p }) => finance.getSale(ctx, p[0]) },
  { method: "PATCH", path: r("/finance/sales/:id"), roles: SALES_AREA_ROLES, run: ({ ctx, p, body }) => finance.updateSale(ctx, p[0], check(S.UpdateSale, body) as never) },
  { method: "POST", path: r("/finance/sales/:id/finalize"), roles: FINANCE_ROLES, run: ({ ctx, p }) => finance.finalize(ctx, p[0]) },
  { method: "POST", path: r("/finance/sales/:id/cancel"), roles: SALES_AREA_ROLES, run: ({ ctx, p, body }) => finance.cancel(ctx, p[0], check(S.Reason, body).reason) },
  { method: "GET", path: r("/finance/sales/:id/invoice"), roles: SALES_AREA_ROLES, run: ({ ctx, p }) => finance.invoice(ctx, p[0]) },
  { method: "POST", path: r("/finance/sales/:id/payments"), roles: FINANCE_ROLES, status: 201, run: ({ ctx, p, body }) => finance.addPayment(ctx, p[0], check(S.Payment, body) as never) },
  { method: "POST", path: r("/finance/payments/:id/void"), roles: FINANCE_ROLES, run: ({ ctx, p, body }) => finance.voidPayment(ctx, p[0], check(S.Reason, body).reason) },
  { method: "GET", path: r("/finance/payments/:id/receipt"), roles: SALES_AREA_ROLES, run: ({ ctx, p }) => finance.receipt(ctx, p[0]) },
  { method: "GET", path: r("/finance/vehicles/:id/costs"), roles: EXPENSE_ROLES, run: ({ ctx, p }) => finance.vehicleCosts(ctx, p[0]) },
  { method: "POST", path: r("/finance/vehicles/:id/expenses"), roles: EXPENSE_ROLES, status: 201, run: ({ ctx, p, body }) => finance.addExpense(ctx, p[0], check(S.Expense, body) as never) },
  { method: "POST", path: r("/finance/expenses/:id/void"), roles: FINANCE_ROLES, run: ({ ctx, p, body }) => finance.voidExpense(ctx, p[0], check(S.Reason, body).reason) },
  { method: "GET", path: r("/finance/report"), roles: FINANCE_ROLES, run: ({ ctx, query }) => finance.report(ctx, check(S.Period, query)) },

  // ── Social media ──
  { method: "GET", path: r("/social/overview"), roles: MANAGERS, run: ({ ctx }) => social.overview(ctx) },
  { method: "POST", path: r("/social/accounts/sandbox"), roles: MANAGERS, status: 201, run: ({ ctx }) => social.connectSandbox(ctx) },
  { method: "DELETE", path: r("/social/accounts/:id"), roles: MANAGERS, run: ({ ctx, p }) => social.disconnect(ctx, p[0]) },
  { method: "GET", path: r("/social/compose/:id"), roles: MANAGERS, run: ({ ctx, p }) => social.compose(ctx, p[0]) },
  { method: "GET", path: r("/social/posts"), roles: MANAGERS, run: ({ ctx }) => social.listPosts(ctx) },
  { method: "POST", path: r("/social/posts"), roles: MANAGERS, status: 201, run: ({ ctx, body }) => social.createPost(ctx, check(S.CreatePost, body) as never) },
  { method: "GET", path: r("/social/posts/:id"), roles: MANAGERS, run: ({ ctx, p }) => social.getPost(ctx, p[0]) },
  { method: "POST", path: r("/social/jobs/:id/retry"), roles: MANAGERS, run: ({ ctx, p }) => social.retry(ctx, p[0]) },
  { method: "POST", path: r("/social/jobs/:id/cancel"), roles: MANAGERS, run: ({ ctx, p }) => social.cancel(ctx, p[0]) },
  { method: "POST", path: r("/social/jobs/:id/manual"), roles: MANAGERS, run: ({ ctx, p, body }) => social.markPostedManually(ctx, p[0], check(S.Manual, body).url) },

  // ── Public website (no sign-in; public fields only) ──
  { method: "GET", path: r("/public/site"), public: true, run: ({ tenant }) => site.site(tenant) },
  { method: "GET", path: r("/public/vehicles"), public: true, run: ({ tenant, query }) => site.list(tenant, check(S.PublicList, query) as never) },
  { method: "GET", path: r("/public/sitemap"), public: true, run: ({ tenant }) => site.sitemap(tenant) },
  { method: "GET", path: r("/public/vehicles/:id"), public: true, run: ({ tenant, p }) => site.detail(tenant, p[0]) },
  { method: "POST", path: r("/public/inquiries"), public: true, status: 201, run: ({ tenant, body, ip }) => site.inquire(tenant, check(S.Inquiry, body) as never, ip) },
];

/** Jobs that are due, for the scheduled run (cron). */
export const runDuePublishing = () => social.runDue();

/**
 * Answers one request in the shape the AUTONEX API used: JSON, with `{ message }` and an HTTP status on
 * failure. The JSON round trip keeps dates and numbers exactly as before.
 */
export async function serve(path: string, init: { method?: string; body?: BodyInit | null; headers?: HeadersInit } = {}): Promise<Response> {
  const method = (init.method ?? "GET").toUpperCase();
  const url = new URL(path, "http://showroom.internal");
  const headers = new Headers(init.headers);
  const json = (status: number, data?: unknown) => new Response(status === 204 || data === undefined ? null : JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
  try {
    const route = routes.find((x) => x.method === method && x.path.test(url.pathname));
    if (!route) throw new NotFoundException(`Cannot ${method} ${url.pathname}`);
    const p = route.path.exec(url.pathname)!.slice(1);
    if (p.some((id) => !isUuid(id))) throw new BadRequestException("Validation failed (uuid is expected)");
    const query = Object.fromEntries(url.searchParams);
    const form = init.body instanceof FormData ? init.body : null;
    let body: unknown = undefined;
    if (typeof init.body === "string" && init.body) {
      try {
        body = JSON.parse(init.body);
      } catch {
        throw new BadRequestException("Invalid JSON");
      }
    }
    const ip = (headers.get("x-client-ip") ?? "unknown").slice(0, 64);
    const token = headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1] ?? null;
    let result: unknown;
    const base = { p, query, body, form, ip } as In;
    if (route.user) {
      if (!token) throw new HttpException("Unauthorized", 401);
      result = await route.run({ ...base, userId: await verifyToken(token) });
    } else if (route.public) {
      const tenant = await showroom();
      if (!tenant) throw new NotFoundException("Showroom not found");
      result = await route.run({ ...base, tenant });
    } else {
      if (!route.roles) throw new Error(`Route ${route.path} says nobody may call it`);
      const ctx = await memberContext(token, route.roles === "member" ? undefined : route.roles);
      result = await route.run({ ...base, ctx });
    }
    const status = route.status ?? 200;
    return json(status, status === 204 ? undefined : result === undefined ? null : JSON.parse(JSON.stringify(result)));
  } catch (e) {
    if (e instanceof HttpException) return json(e.status, { message: e.message, statusCode: e.status });
    console.error("showroom server:", e instanceof Error ? e.message : e);
    return json(500, { message: "Internal server error", statusCode: 500 });
  }
}
