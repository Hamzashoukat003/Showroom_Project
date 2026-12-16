import "server-only";
import { z } from "zod";
import { PROVIDER_IDS } from "./providers";
import {
  ACTIVITY_KINDS,
  BODY_PANEL_CODES,
  DOCUMENT_KINDS,
  DOCUMENTS_ON_FILE,
  EXPENSE_CATEGORIES,
  FOLLOW_UP_KINDS,
  IMAGE_KINDS,
  LEAD_KINDS,
  LEAD_SOURCES,
  LEAD_STATUSES,
  PAYMENT_KINDS,
  PAYMENT_METHODS,
  ROLES,
  SALE_STATUSES,
  VEHICLE_STATUSES,
} from "./shared";

/*
 * What each request may contain. Unknown fields are refused, as the API did. "Optional" also accepts null,
 * which clears a field where the column allows it.
 */

const keys = <T extends Record<string, unknown>>(o: T) => Object.keys(o) as [string, ...string[]];
const opt = <T extends z.ZodType>(t: T) => t.nullish();
const str = (min: number, max: number) => z.string().min(min).max(max);
const int = (min: number, max: number) => z.number().int().min(min).max(max);
const uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, "must be a UUID");
const qInt = (min: number, max: number) => z.coerce.number().int().min(min).max(max).optional();
const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const ISO = z.iso.datetime({ offset: true });
const PHONE = z.string().regex(/^\+?[0-9 -]{7,20}$/, "phone must be a phone number");
const MONEY = z.string().regex(/^\d{1,12}(\.\d{1,2})?$/);
const POSITIVE_MONEY = z.string().regex(/^(?!0+(\.0+)?$)\d{1,12}(\.\d{1,2})?$/);
const YEAR_MAX = new Date().getFullYear() + 1;

// ── Stock ──

const vehicleFields = {
  make: opt(str(1, 40)),
  model: opt(str(1, 60)),
  variant: opt(z.string().max(80)),
  modelYear: opt(int(1950, YEAR_MAX)),
  registrationYear: opt(int(1950, YEAR_MAX)),
  registrationCity: opt(z.string().max(60)),
  registrationNumber: opt(z.string().max(20)),
  mileageKm: opt(int(0, 2_000_000)),
  engineCc: opt(int(0, 10_000)),
  fuel: opt(z.enum(["petrol", "diesel", "hybrid", "electric", "cng", "lpg"])),
  transmission: opt(z.enum(["manual", "automatic"])),
  bodyType: opt(z.enum(["sedan", "hatchback", "suv", "crossover", "pickup", "van", "coupe", "convertible", "wagon"])),
  exteriorColor: opt(z.string().max(40)),
  interiorColor: opt(z.string().max(40)),
  askingPricePkr: opt(MONEY),
  purchasePricePkr: opt(MONEY),
  acquisitionDate: opt(DATE),
  chassisNumber: opt(z.string().max(40)),
  engineNumber: opt(z.string().max(40)),
  vin: opt(z.string().max(40)),
  previousOwners: opt(int(0, 20)),
  importStatus: opt(z.enum(["local", "imported"])),
  documentsOnFile: opt(z.array(z.enum(keys(DOCUMENTS_ON_FILE)))),
  title: opt(z.string().max(140)),
  summary: opt(z.string().max(300)),
  description: opt(z.string().max(5000)),
  features: opt(z.array(str(1, 40)).max(40)),
  internalNotes: opt(z.string().max(2000)),
  branchId: opt(uuid),
};
export const UpdateVehicle = z.strictObject(vehicleFields);
export const CreateVehicle = z.strictObject({ ...vehicleFields, make: str(1, 40), model: str(1, 60), modelYear: int(1950, YEAR_MAX) });
export const VehicleStatus = z.strictObject({ status: z.enum(VEHICLE_STATUSES) });
export const VehicleList = z.object({
  status: z.enum([...VEHICLE_STATUSES, "active"]).optional(),
  q: z.string().max(60).optional(),
  sort: z.enum(["updated", "newest", "oldest", "price_asc", "price_desc"]).optional(),
  page: qInt(1, 500),
});
export const ImageMeta = z.strictObject({ kind: z.enum(keys(IMAGE_KINDS)).optional(), panel: z.enum(BODY_PANEL_CODES as [string, ...string[]]).optional() });
export const DocumentMeta = z.strictObject({ kind: z.enum(keys(DOCUMENT_KINDS)) });
export const ImageOrder = z.strictObject({ ids: z.array(uuid).max(60) });
const entry = z.object({ value: z.string().optional(), notes: z.string().nullish() });
export const SaveInspection = z.strictObject({
  panels: z.record(z.string(), entry).optional(),
  checks: z.record(z.string(), entry).optional(),
  notes: opt(z.string().max(2000)),
  publicSummary: opt(z.string().max(500)),
});

// ── Customers and leads ──

const customer = {
  name: str(2, 100),
  phone: PHONE,
  email: opt(z.email()),
  city: opt(z.string().max(80)),
  budgetMinPkr: opt(MONEY),
  budgetMaxPkr: opt(MONEY),
  preferences: opt(z.string().max(1000)),
};
export const UpdateCustomer = z.strictObject({ ...customer, name: customer.name.optional(), phone: PHONE.optional() });
export const CreateLead = z.strictObject({
  customerId: uuid.optional(),
  customer: z.strictObject(customer).optional(),
  source: z.enum(keys(LEAD_SOURCES)),
  kind: z.enum(keys(LEAD_KINDS)).optional(),
  vehicleId: uuid.optional(),
  assignedTo: uuid.optional(),
  note: z.string().max(4000).optional(),
});
export const UpdateLead = z.strictObject({
  status: z.enum(keys(LEAD_STATUSES)).optional(),
  lostReason: str(2, 300).optional(),
  assignedTo: uuid.nullish(),
  vehicleId: uuid.nullish(),
  kind: z.enum(keys(LEAD_KINDS)).optional(),
  source: z.enum(keys(LEAD_SOURCES)).optional(),
});
export const Activity = z.strictObject({ kind: z.enum(keys(ACTIVITY_KINDS)), body: str(1, 4000) });
export const FollowUp = z.strictObject({ kind: z.enum(keys(FOLLOW_UP_KINDS)), dueAt: ISO, note: z.string().max(1000).optional(), assignedTo: uuid.optional() });
export const CompleteFollowUp = z.strictObject({ outcome: z.string().max(1000).optional() });
export const LeadList = z.object({
  status: z.enum(["open", "closed", ...keys(LEAD_STATUSES)]).optional(),
  source: z.enum(keys(LEAD_SOURCES)).optional(),
  assigned: z.string().regex(/^(me|unassigned|[0-9a-f-]{36})$/).optional(),
  q: z.string().max(60).optional(),
  page: qInt(1, 500),
});
export const Period = z.object({ from: DATE.optional(), to: DATE.optional() });

// ── Sales and money ──

export const CreateSale = z.strictObject({
  vehicleId: uuid,
  leadId: uuid.optional(),
  customerId: uuid.optional(),
  buyer: z.strictObject({ name: str(2, 100), phone: PHONE }).optional(),
  salespersonId: uuid.optional(),
  salePricePkr: POSITIVE_MONEY,
  saleDate: DATE.optional(),
  notes: z.string().max(1000).optional(),
});
export const UpdateSale = z.strictObject({ salePricePkr: POSITIVE_MONEY.optional(), saleDate: DATE.optional(), notes: z.string().max(1000).nullish(), salespersonId: uuid.optional() });
export const Reason = z.strictObject({ reason: str(3, 300) });
export const Payment = z.strictObject({
  kind: z.enum(keys(PAYMENT_KINDS)),
  method: z.enum(keys(PAYMENT_METHODS)),
  amountPkr: POSITIVE_MONEY,
  receivedOn: DATE.optional(),
  reference: z.string().max(120).optional(),
  note: z.string().max(500).optional(),
});
export const Expense = z.strictObject({ category: z.enum(keys(EXPENSE_CATEGORIES)), amountPkr: POSITIVE_MONEY, incurredOn: DATE.optional(), vendor: z.string().max(120).optional(), note: z.string().max(500).optional() });
export const SaleList = z.object({ status: z.enum(["open", ...keys(SALE_STATUSES)]).optional(), q: z.string().max(60).optional(), page: qInt(1, 500) });

// ── Social ──

export const CreatePost = z.strictObject({
  vehicleId: uuid,
  imageIds: z.array(uuid).min(1).max(10),
  targets: z.array(z.strictObject({ provider: z.enum(PROVIDER_IDS as unknown as [string, ...string[]]), caption: str(1, 5000) })).min(1).max(6),
  scheduledAt: ISO.optional(),
});
export const Manual = z.strictObject({ url: z.url({ protocol: /^https$/ }).min(10).max(1000) });

// ── Staff ──

const STAFF_ROLES = ROLES.filter((r) => r !== "super_admin") as [string, ...string[]];
export const AddStaff = z.strictObject({ email: z.email(), role: z.enum(STAFF_ROLES) });
export const ChangeRole = z.strictObject({ role: z.enum(STAFF_ROLES) });

// ── Public website ──

export const Inquiry = z.strictObject({
  kind: z.enum(["vehicle", "contact", "sell_your_car"]),
  vehicleId: uuid.optional(),
  name: str(2, 100),
  phone: PHONE,
  email: z.email().optional(),
  message: z.string().max(2000).optional(),
  details: z.strictObject({ make: str(1, 40), model: str(1, 60), year: int(1950, 2100), mileageKm: int(0, 2_000_000).optional(), expectedPricePkr: z.string().regex(/^\d{1,12}$/).optional() }).optional(),
  website: z.string().max(200).optional(),
});
export const PublicList = z.object({ page: qInt(1, 200) });
