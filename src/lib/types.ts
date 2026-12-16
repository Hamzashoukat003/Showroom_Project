export const BODY_TYPES = ["Sedan", "Hatchback", "SUV", "Crossover", "Coupe", "Sports Car", "Luxury Car", "Pickup", "MPV", "Van", "Convertible", "Wagon"] as const;
export const FUEL_TYPES = ["Petrol", "Diesel", "Hybrid", "Plug-in Hybrid", "Electric", "CNG", "LPG"] as const;
export const TRANSMISSIONS = ["Automatic", "Manual"] as const;
export const VEHICLE_STATUSES = ["Draft", "Under Inspection", "Ready for Sale", "Published", "Reserved", "Sold", "Archived"] as const;
export const PANEL_CONDITIONS = ["Original", "Repainted", "Shower", "Replaced", "Minor damage", "Damaged", "Not inspected"] as const;

export type BodyType = (typeof BODY_TYPES)[number];
export type FuelType = (typeof FUEL_TYPES)[number];
export type Transmission = (typeof TRANSMISSIONS)[number];
export type VehicleStatus = (typeof VEHICLE_STATUSES)[number];
export type PanelCondition = (typeof PANEL_CONDITIONS)[number];

export const PANELS = {
  frontBumper: "Front bumper",
  bonnet: "Bonnet",
  roof: "Roof",
  boot: "Boot",
  rearBumper: "Rear bumper",
  frontLeftFender: "Front left fender",
  frontRightFender: "Front right fender",
  frontLeftDoor: "Front left door",
  frontRightDoor: "Front right door",
  rearLeftDoor: "Rear left door",
  rearRightDoor: "Rear right door",
  rearLeftFender: "Rear left fender",
  rearRightFender: "Rear right fender",
  pillars: "Pillars",
} as const;
export type PanelKey = keyof typeof PANELS;

export type CheckResult = "Good" | "Fair" | "Needs attention" | "Fault found" | "Not applicable" | "Not inspected";
export type Check = { item: string; result: CheckResult; note?: string };

/** Parts the inspector did not record stay null or empty, and the report leaves them out. */
export type Inspection = {
  inspectedOn: string;
  /** Counts over every stored panel, when the report has more panels than the map shows */
  panelCount?: { total: number; original: number; unchecked: number };
  overall: string | null;
  remarks: string | null;
  panels: Record<PanelKey, PanelCondition>;
  mechanical: Check[];
  interior: Check[];
  tyres: { position: string; treadPercent: number }[];
  documents: { item: string; status: "Verified" | "Pending" | "Not applicable" }[];
};

/** Only fields that are safe to show the public. Costs stay in lib/staff/cars.ts. */
export type Vehicle = {
  id: string;
  slug: string;
  /** Short stock number, for people to quote */
  ref: string;
  make: string;
  model: string;
  variant: string | null;
  year: number;
  registrationYear: number | null;
  registeredIn: string | null;
  price: number;
  mileageKm: number | null;
  fuel: FuelType | null;
  transmission: Transmission | null;
  engineCc: number | null;
  batteryKwh: number | null;
  body: BodyType | null;
  drive: "FWD" | "RWD" | "AWD" | "4WD" | null;
  doors: number | null;
  seats: number | null;
  color: string | null;
  /** Where the car can be seen. Registration city is registeredIn. */
  city: string | null;
  condition: "New" | "Used" | null;
  featured: boolean;
  isNew: boolean;
  status: VehicleStatus;
  publishedOn: string;
  updatedOn: string;
  images: string[];
  features: string[];
  summary: string | null;
  /** null until an inspection has been completed and approved */
  inspection: Inspection | null;
};

export const vehicleName = (v: Pick<Vehicle, "make" | "model" | "variant">) => [v.make, v.model, v.variant].filter(Boolean).join(" ");
