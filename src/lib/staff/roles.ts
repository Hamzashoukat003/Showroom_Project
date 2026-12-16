/*
 * Roles as stored in the showroom database. These lists only decide what a page offers. The API checks the
 * role again on every request and the database enforces it once more, so hiding a link is never the protection.
 */
export const ROLES = {
  showroom_owner: { label: "Owner", can: "Everything, including staff and the plan" },
  manager: { label: "General manager", can: "Everything except changing staff" },
  sales_rep: { label: "Sales executive", can: "Own leads and sales. Cannot see costs or profit" },
  inventory_manager: { label: "Inventory manager", can: "Cars, photos, documents and costs" },
  inspection_officer: { label: "Inspection officer", can: "Inspection reports" },
  accountant: { label: "Accountant", can: "Sales, payments, invoices and the finance report" },
} as const;
export type Role = keyof typeof ROLES;

const MONEY: Role[] = ["showroom_owner", "manager", "accountant"];
const LEADS: Role[] = ["showroom_owner", "manager", "sales_rep"];
const EDIT: Role[] = ["showroom_owner", "manager", "inventory_manager"];
const TEAM: Role[] = ["showroom_owner", "manager"];

export const can = {
  money: (r: Role) => MONEY.includes(r),
  leads: (r: Role) => LEADS.includes(r),
  /** Give leads and follow-ups to others, see everyone's follow-ups, and read the lead report. */
  assignLeads: (r: Role) => TEAM.includes(r),
  sales: (r: Role) => MONEY.includes(r) || r === "sales_rep",
  editCars: (r: Role) => EDIT.includes(r),
  /** Only these two put a car on the website. An inventory manager prepares it and they approve it. */
  publish: (r: Role) => TEAM.includes(r),
  deleteCars: (r: Role) => TEAM.includes(r),
  inspect: (r: Role) => TEAM.includes(r) || r === "inspection_officer",
  costs: (r: Role) => MONEY.includes(r) || r === "inventory_manager",
  /** Post cars to Instagram, Facebook and OLX. */
  social: (r: Role) => TEAM.includes(r),
  viewTeam: (r: Role) => TEAM.includes(r),
  changeTeam: (r: Role) => r === "showroom_owner",
};

/** Shown in the menu as not built yet. Remove a line when its pages exist. */
export const PLANNED: { label: string; phase: number }[] = [];
