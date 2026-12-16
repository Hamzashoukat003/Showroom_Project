import type { CheckResult, Inspection, PanelCondition, PanelKey } from "@/lib/types";

/* How inspections are stored in the showroom database, and how this site names the same things. */

/** Every stored panel, front to back. */
export const STORED_PANELS: Record<string, string> = {
  front_bumper: "Front bumper",
  bonnet: "Bonnet",
  fender_fl: "Front left fender",
  fender_fr: "Front right fender",
  door_fl: "Front left door",
  door_fr: "Front right door",
  door_rl: "Rear left door",
  door_rr: "Rear right door",
  quarter_rl: "Rear left fender",
  quarter_rr: "Rear right fender",
  roof: "Roof",
  trunk: "Boot",
  rear_bumper: "Rear bumper",
  pillar_a_l: "Left front pillar (A)",
  pillar_a_r: "Right front pillar (A)",
  pillar_b_l: "Left middle pillar (B)",
  pillar_b_r: "Right middle pillar (B)",
  pillar_c_l: "Left rear pillar (C)",
  pillar_c_r: "Right rear pillar (C)",
};

/** This site's panel names to the stored ones. The six stored pillars are shown as one. */
const PANEL: Record<Exclude<PanelKey, "pillars">, string> = {
  frontBumper: "front_bumper",
  bonnet: "bonnet",
  roof: "roof",
  boot: "trunk",
  rearBumper: "rear_bumper",
  frontLeftFender: "fender_fl",
  frontRightFender: "fender_fr",
  frontLeftDoor: "door_fl",
  frontRightDoor: "door_fr",
  rearLeftDoor: "door_rl",
  rearRightDoor: "door_rr",
  rearLeftFender: "quarter_rl",
  rearRightFender: "quarter_rr",
};
const PILLARS = ["pillar_a_l", "pillar_a_r", "pillar_b_l", "pillar_b_r", "pillar_c_l", "pillar_c_r"];
export const CONDITION: Record<string, PanelCondition> = { genuine: "Original", painted: "Repainted", replaced: "Replaced", minor_damage: "Minor damage", major_damage: "Damaged" };
/** Worst first. "Not inspected" outranks "Original" so one unchecked pillar is never reported as fine. */
const WORST: PanelCondition[] = ["Damaged", "Replaced", "Minor damage", "Repainted", "Not inspected", "Original"];
export const CHECK: Record<string, CheckResult> = { ok: "Good", attention: "Needs attention", fault: "Fault found" };
/** Stored mechanical checks and their labels. */
export const CHECK_ITEMS: Record<string, string> = { engine: "Engine", gearbox: "Gearbox", suspension: "Suspension", ac: "Air conditioning", battery: "Battery", brakes: "Brakes", steering: "Steering", electrical: "Electrical system", tyres: "Tyres", cooling: "Cooling system" };

export type StoredReport = { summary: string | null; approvedAt: string; panels: Record<string, string>; checks: Record<string, string> };

export function toInspection(r: StoredReport): Inspection {
  // Anything missing or unrecognised is "not inspected", never "original" or "good".
  const condition = (key: string) => CONDITION[r.panels[key]] ?? "Not inspected";
  const pillars = PILLARS.map(condition);
  const every = Object.keys(STORED_PANELS).map(condition);
  const count = (c: PanelCondition) => every.filter((e) => e === c).length;
  return {
    inspectedOn: r.approvedAt,
    panelCount: { total: every.length, original: count("Original"), unchecked: count("Not inspected") },
    overall: null,
    remarks: r.summary,
    panels: {
      ...(Object.fromEntries(Object.entries(PANEL).map(([ours, theirs]) => [ours, condition(theirs)])) as Record<keyof typeof PANEL, PanelCondition>),
      pillars: WORST.find((c) => pillars.includes(c))!,
    },
    mechanical: Object.entries(CHECK_ITEMS).map(([key, item]) => ({ item, result: CHECK[r.checks[key]] ?? "Not inspected" })),
    interior: [],
    tyres: [],
    documents: [],
  };
}

/** A report with gaps is never shown as a plain "Inspected". */
export const inspectionLabel = (i: Inspection) =>
  Object.values(i.panels).includes("Not inspected") || i.mechanical.some((c) => c.result === "Not inspected") ? "Partly inspected" : "Inspected";
