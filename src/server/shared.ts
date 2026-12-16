export const ROLES = [
  'super_admin',
  'showroom_owner',
  'manager',
  'sales_rep',
  'inventory_manager',
  'inspection_officer',
  'accountant',
] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  super_admin: 'Super Admin',
  showroom_owner: 'Showroom owner',
  manager: 'Manager',
  sales_rep: 'Sales representative',
  inventory_manager: 'Inventory manager',
  inspection_officer: 'Inspection officer',
  accountant: 'Accountant',
};

export const TENANT_STATUS_LABELS = {
  pending: 'Awaiting approval',
  active: 'Active',
  suspended: 'Suspended',
} as const;
export type TenantStatus = keyof typeof TENANT_STATUS_LABELS;

export const VEHICLE_STATUSES = ['draft', 'available', 'reserved', 'sold', 'archived'] as const;
export type VehicleStatus = (typeof VEHICLE_STATUSES)[number];

/** Money is carried as a decimal string (e.g. "4250000.00") — never a JS float. */
export type MoneyPKR = string & { readonly __brand: 'MoneyPKR' };

/** "4250000.00" → "Rs 4,250,000". String/BigInt only — no floating point. */
export function formatPKR(
  amount: string | null | undefined,
  opts: { paisa?: boolean } = {},
): string {
  if (amount == null || !/^\d+(\.\d+)?$/.test(amount)) return '—';
  const [int = '0', frac = ''] = amount.split('.');
  const grouped = BigInt(int).toLocaleString('en-US');
  const paisa = frac.padEnd(2, '0').slice(0, 2);
  return opts.paisa || (paisa !== '00' && paisa !== '')
    ? `Rs ${grouped}.${paisa}`
    : `Rs ${grouped}`;
}

// Inventory, media and inspection vocabulary shared by the API and the web app.
// Keep in sync with the CHECK constraints in supabase/migrations/20261207000100_inventory_inspection.sql.

/** Body panels in diagram order (front to back). */
export const BODY_PANELS = {
  front_bumper: 'Front bumper',
  bonnet: 'Bonnet',
  fender_fl: 'Front-left fender',
  fender_fr: 'Front-right fender',
  pillar_a_l: 'Left A-pillar',
  pillar_a_r: 'Right A-pillar',
  door_fl: 'Front-left door',
  door_fr: 'Front-right door',
  roof: 'Roof',
  pillar_b_l: 'Left B-pillar',
  pillar_b_r: 'Right B-pillar',
  door_rl: 'Rear-left door',
  door_rr: 'Rear-right door',
  pillar_c_l: 'Left C-pillar',
  pillar_c_r: 'Right C-pillar',
  quarter_rl: 'Rear-left quarter panel',
  quarter_rr: 'Rear-right quarter panel',
  trunk: 'Trunk',
  rear_bumper: 'Rear bumper',
} as const;
export type BodyPanel = keyof typeof BODY_PANELS;
export const BODY_PANEL_CODES = Object.keys(BODY_PANELS) as BodyPanel[];

export const PANEL_CONDITIONS = {
  genuine: 'Genuine',
  painted: 'Painted',
  replaced: 'Replaced',
  minor_damage: 'Minor damage',
  major_damage: 'Major damage',
  not_inspected: 'Not inspected',
} as const;
export type PanelCondition = keyof typeof PANEL_CONDITIONS;

export const MECHANICAL_ITEMS = {
  engine: 'Engine',
  gearbox: 'Gearbox',
  suspension: 'Suspension',
  ac: 'Air conditioning',
  battery: 'Battery',
  brakes: 'Brakes',
  steering: 'Steering',
  electrical: 'Electrical system',
  tyres: 'Tyres',
  cooling: 'Cooling system',
} as const;
export type MechanicalItem = keyof typeof MECHANICAL_ITEMS;
export const MECHANICAL_CODES = Object.keys(MECHANICAL_ITEMS) as MechanicalItem[];

export const CHECK_RESULTS = {
  ok: 'OK',
  attention: 'Needs attention',
  fault: 'Fault',
  not_inspected: 'Not inspected',
} as const;
export type CheckResult = keyof typeof CHECK_RESULTS;

export const IMAGE_KINDS = {
  exterior: 'Exterior',
  interior: 'Interior',
  engine: 'Engine bay',
  dashboard: 'Dashboard',
  odometer: 'Odometer',
  inspection: 'Inspection',
  other: 'Other',
} as const;
export type ImageKind = keyof typeof IMAGE_KINDS;

export const DOCUMENT_KINDS = {
  registration: 'Registration book / smart card',
  token_tax: 'Token tax receipt',
  transfer_letter: 'Transfer letter',
  invoice: 'Purchase invoice',
  customs: 'Customs / import papers',
  other: 'Other',
} as const;
export type DocumentKind = keyof typeof DOCUMENT_KINDS;

/** Physical items held in the showroom's file for the car. */
export const DOCUMENTS_ON_FILE = {
  original_file: 'Original file',
  smart_card: 'Smart card',
  number_plates: 'Number plates',
  tax_paid: 'Token tax paid',
  spare_key: 'Spare key',
} as const;
export type DocumentOnFile = keyof typeof DOCUMENTS_ON_FILE;

export const MAX_PHOTOS_PER_VEHICLE = 40;
/** Per-request upload cap (Vercel's request-size limit is 4.5 MB). */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

// ── CRM (keep in sync with supabase/migrations/20261207000200_crm.sql) ──────

export const LEAD_SOURCES = {
  website: 'Website',
  facebook: 'Facebook',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  olx: 'OLX',
  whatsapp: 'WhatsApp',
  phone: 'Phone call',
  walk_in: 'Walk-in',
} as const;
export type LeadSource = keyof typeof LEAD_SOURCES;

/** Pipeline in order; the last two close the lead. */
export const LEAD_STATUSES = {
  new: 'New',
  contacted: 'Contacted',
  interested: 'Interested',
  negotiation: 'Negotiation',
  visit_scheduled: 'Visit scheduled',
  token_received: 'Token received',
  converted: 'Converted',
  lost: 'Lost',
} as const;
export type LeadStatus = keyof typeof LEAD_STATUSES;
export const OPEN_LEAD_STATUSES: LeadStatus[] = [
  'new',
  'contacted',
  'interested',
  'negotiation',
  'visit_scheduled',
  'token_received',
];

export const LEAD_KINDS = {
  buy: 'Buying',
  sell: 'Selling / trade-in',
  general: 'General',
} as const;
export type LeadKind = keyof typeof LEAD_KINDS;

/** History entries staff can add by hand (others are written by the system). */
export const ACTIVITY_KINDS = {
  note: 'Note',
  call: 'Call',
  whatsapp: 'WhatsApp',
  sms: 'SMS',
  email: 'Email',
  visit: 'Visit',
} as const;
export type ActivityKind = keyof typeof ACTIVITY_KINDS;

export const FOLLOW_UP_KINDS = {
  call: 'Call',
  visit: 'Showroom visit',
  whatsapp: 'WhatsApp',
  other: 'Other',
} as const;
export type FollowUpKind = keyof typeof FOLLOW_UP_KINDS;

/** Roles that work with customers and leads. */
export const CRM_ROLES: Role[] = ['showroom_owner', 'manager', 'sales_rep'];

// ── Sales and finance (phase 6) ──

export const EXPENSE_CATEGORIES = {
  repair: 'Repair',
  maintenance: 'Maintenance',
  detailing: 'Detailing',
  transport: 'Transport',
  registration: 'Registration / transfer',
  commission: 'Commission',
  other: 'Other',
} as const;
export type ExpenseCategory = keyof typeof EXPENSE_CATEGORIES;

export const SALE_STATUSES = {
  draft: 'Draft',
  finalized: 'Finalized',
  cancelled: 'Cancelled',
} as const;
export type SaleStatus = keyof typeof SALE_STATUSES;

export const PAYMENT_KINDS = {
  token: 'Token',
  advance: 'Advance',
  instalment: 'Instalment',
  final: 'Full / final payment',
  refund: 'Refund',
} as const;
export type PaymentKind = keyof typeof PAYMENT_KINDS;

export const PAYMENT_METHODS = {
  cash: 'Cash',
  bank_transfer: 'Bank transfer',
  cheque: 'Cheque',
  card: 'Card',
  other: 'Other',
} as const;
export type PaymentMethod = keyof typeof PAYMENT_METHODS;

/** See every sale, take payments, finalize, see profit. */
export const FINANCE_ROLES: Role[] = ['showroom_owner', 'manager', 'accountant'];
/** Can open the sales area (reps see their own sales only). */
export const SALES_AREA_ROLES: Role[] = ['showroom_owner', 'manager', 'accountant', 'sales_rep'];
/** Can record vehicle expenses. */
export const EXPENSE_ROLES: Role[] = [
  'showroom_owner',
  'manager',
  'inventory_manager',
  'accountant',
];
