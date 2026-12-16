import { CONDITION } from "@/lib/inspection";

/* Car details as the showroom API takes them. Shared by the form, the pages and the server's checks. */

const FUELS = { petrol: "Petrol", diesel: "Diesel", hybrid: "Hybrid", electric: "Electric", cng: "CNG", lpg: "LPG" };
const BODIES = { sedan: "Sedan", hatchback: "Hatchback", suv: "SUV", crossover: "Crossover", pickup: "Pickup", van: "Van", coupe: "Coupe", convertible: "Convertible", wagon: "Wagon" };

export const ON_FILE: Record<string, string> = { original_file: "Original file", smart_card: "Smart card", number_plates: "Number plates", tax_paid: "Token tax paid", spare_key: "Spare key" };
export const PHOTO_KINDS: Record<string, string> = { exterior: "Exterior", interior: "Interior", dashboard: "Dashboard", engine: "Engine bay", odometer: "Odometer", other: "Other" };
export const DOCUMENT_KINDS: Record<string, string> = { registration: "Registration book or smart card", token_tax: "Token tax receipt", transfer_letter: "Transfer letter", invoice: "Purchase receipt", customs: "Customs or import papers", other: "Other" };
export const MAX_FILE = 4 * 1024 * 1024;

export type Def = {
  name: string;
  label: string;
  kind: "text" | "int" | "money" | "date" | "choice" | "area" | "lines" | "checks";
  required?: boolean;
  hint?: string;
  max?: number;
  min?: number;
  options?: Record<string, string>;
  wide?: boolean;
};

export const GROUPS: { id: string; title: string; note: string; confidential?: boolean; fields: Def[] }[] = [
  {
    id: "basic",
    title: "Car details",
    note: "Shown on the website once the car is published.",
    fields: [
      { name: "make", label: "Make", kind: "text", required: true, max: 40 },
      { name: "model", label: "Model", kind: "text", required: true, max: 60 },
      { name: "variant", label: "Variant", kind: "text", max: 80 },
      { name: "modelYear", label: "Model year", kind: "int", required: true, min: 1950 },
      { name: "mileageKm", label: "Mileage (km)", kind: "int", max: 2_000_000 },
      { name: "bodyType", label: "Body type", kind: "choice", options: BODIES },
      { name: "fuel", label: "Fuel", kind: "choice", options: FUELS },
      { name: "transmission", label: "Transmission", kind: "choice", options: { automatic: "Automatic", manual: "Manual" } },
      { name: "engineCc", label: "Engine (cc)", kind: "int", max: 10_000, hint: "Leave empty for electric cars" },
      { name: "exteriorColor", label: "Colour", kind: "text", max: 40 },
      { name: "interiorColor", label: "Interior colour", kind: "text", max: 40 },
      { name: "registrationYear", label: "Registration year", kind: "int", min: 1950 },
      { name: "registrationCity", label: "Registered in", kind: "text", max: 60 },
      { name: "importStatus", label: "Local or imported", kind: "choice", options: { local: "Local", imported: "Imported" } },
      { name: "previousOwners", label: "Previous owners", kind: "int", max: 20 },
    ],
  },
  {
    id: "selling",
    title: "Price and description",
    note: "Shown on the website once the car is published.",
    fields: [
      { name: "askingPricePkr", label: "Asking price (PKR)", kind: "money", hint: "Needed before publishing" },
      { name: "summary", label: "Short summary", kind: "text", max: 300, wide: true, hint: "One or two sentences" },
      { name: "description", label: "Full description", kind: "area", max: 5000, wide: true },
      { name: "features", label: "Features", kind: "lines", wide: true, hint: "One on each line, for example: Sunroof" },
    ],
  },
  {
    id: "identity",
    title: "Registration and numbers",
    note: "Private. Never shown on the website, and hidden from sales staff.",
    confidential: true,
    fields: [
      { name: "registrationNumber", label: "Registration number", kind: "text", max: 20 },
      { name: "chassisNumber", label: "Chassis number", kind: "text", max: 40 },
      { name: "engineNumber", label: "Engine number", kind: "text", max: 40 },
      { name: "vin", label: "VIN, if different", kind: "text", max: 40 },
      { name: "documentsOnFile", label: "Held in our file", kind: "checks", options: ON_FILE, wide: true },
    ],
  },
  {
    id: "purchase",
    title: "Purchase",
    note: "Private. Hidden from sales and inspection staff.",
    confidential: true,
    fields: [
      { name: "purchasePricePkr", label: "Purchase price (PKR)", kind: "money" },
      { name: "acquisitionDate", label: "Purchase date", kind: "date" },
    ],
  },
  {
    id: "notes",
    title: "Staff notes",
    note: "Never shown on the website. All staff can read these, so leave out costs and seller details.",
    confidential: true,
    fields: [{ name: "internalNotes", label: "Notes", kind: "area", max: 2000, wide: true }],
  },
];
const ALL = GROUPS.flatMap((g) => g.fields);

type Value = string | number | string[] | null;

/** Turns the submitted form into what the API stores, or says what to correct. Runs on the server. */
export function readCar(form: FormData) {
  const errors: Record<string, string> = {};
  const car: Record<string, Value> = {};
  const latestYear = new Date().getFullYear() + 1;
  for (const f of ALL) {
    const raw = String(form.get(f.name) ?? "").trim();
    const fail = (message: string) => (errors[f.name] = message);
    if (f.kind === "checks") car[f.name] = form.getAll(f.name).map(String).filter((v) => f.options![v]);
    else if (f.kind === "lines") {
      const lines = [...new Set(raw.split(/[\n,]/).map((l) => l.trim()).filter(Boolean))];
      if (lines.length > 40) fail("Use at most 40 features");
      else if (lines.some((l) => l.length > 40)) fail("Keep each feature under 40 letters");
      car[f.name] = lines;
    } else if (!raw) {
      if (f.required) fail(`Enter the ${f.label.toLowerCase()}`);
      car[f.name] = null;
    } else if (f.kind === "int" || f.kind === "money") {
      const digits = raw.replace(/[,\s]/g, "");
      const max = f.name.endsWith("Year") ? latestYear : (f.max ?? 999_999_999_999);
      if (!/^\d+$/.test(digits)) fail("Use numbers only");
      else if (Number(digits) < (f.min ?? 0) || Number(digits) > max) fail(f.name.endsWith("Year") ? `Enter a year from ${f.min} to ${max}` : `Enter at most ${max.toLocaleString("en-US")}`);
      else if (f.kind === "money" && Number(digits) === 0) fail("Enter a price, or leave it empty");
      car[f.name] = f.kind === "money" ? digits : Number(digits);
    } else if (f.kind === "choice") {
      if (!f.options![raw]) fail("Choose from the list");
      car[f.name] = raw;
    } else if (f.kind === "date") {
      const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" }).format(new Date());
      if (!/^\d{4}-\d{2}-\d{2}$/.test(raw) || Number.isNaN(Date.parse(raw))) fail("Enter a date");
      else if (raw > today) fail("This date is in the future");
      car[f.name] = raw;
    } else {
      if (f.max && raw.length > f.max) fail(`Use at most ${f.max} letters`);
      car[f.name] = raw;
    }
  }
  if (!errors.registrationYear && !errors.modelYear && car.registrationYear && Number(car.registrationYear) < Number(car.modelYear)) errors.registrationYear = "This is before the model year";
  return { car, errors };
}

export type CarStatus = "draft" | "available" | "reserved" | "sold" | "archived";
export const STATUS = { draft: "Draft", available: "Published", reserved: "Reserved", sold: "Sold", archived: "Archived" } as const satisfies Record<CarStatus, string>;

type Progress = { status: CarStatus; askingPricePkr: string | null; inspection: string | null; photoCount: number };

/** A draft's place in the workflow, worked out from its records: the database itself only stores "draft". */
export function stage(c: Progress): keyof typeof STAGE_TONE {
  if (c.status !== "draft") return STATUS[c.status];
  if (c.inspection === "draft") return "Under inspection";
  return c.inspection === "approved" && c.askingPricePkr && c.photoCount > 0 ? "Ready for sale" : STATUS.draft;
}
export const STAGE_TONE = { Draft: "neutral", "Under inspection": "warn", "Ready for sale": "gold", Published: "good", Reserved: "warn", Sold: "ink", Archived: "neutral" } as const;

/** What buyers must be told before a car can be published. */
export function missing(c: { photoCount: number } & Record<"askingPricePkr" | "mileageKm" | "bodyType" | "fuel" | "transmission", unknown>) {
  return [
    c.askingPricePkr == null && "asking price",
    c.photoCount === 0 && "at least one photo",
    c.mileageKm == null && "mileage",
    c.bodyType == null && "body type",
    c.fuel == null && "fuel",
    c.transmission == null && "transmission",
  ].filter((x) => x !== false);
}

export const CONDITION_CODES = { ...CONDITION, not_inspected: "Not inspected" };
