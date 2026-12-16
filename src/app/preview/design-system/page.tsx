import { AdminHeading } from "@/components/admin/parts";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { PanelMap } from "@/components/vehicle/panel-map";
import { VehicleCardSkeleton } from "@/components/vehicle/vehicle-card";
import { PANEL_CONDITIONS, PANELS, VEHICLE_STATUSES, type Inspection } from "@/lib/types";
import { requirePreview } from "@/lib/preview-gate";

const COLORS = [
  ["Midnight charcoal", "#101820", "Hero, navigation, footer, main buttons"],
  ["Champagne gold", "#d6a85c", "One main action per view, highlights on charcoal"],
  ["Deep gold", "#7a5720", "Gold text on light backgrounds"],
  ["Warm ivory", "#e9e5dc", "Public page background"],
  ["Paper", "#f5f3ee", "Admin background, quiet sections"],
  ["Slate grey", "#52636a", "Secondary text, form borders"],
  ["White", "#ffffff", "Cards, tables and forms"],
  ["Danger", "#a63a2b", "Errors, damage, money overdue"],
];

const TYPE = [
  ["text-7xl font-extrabold tracking-[-0.05em]", "Hero"],
  ["text-4xl font-extrabold", "Page title"],
  ["text-2xl font-extrabold", "Section title"],
  ["text-lg font-bold", "Card title"],
  ["text-base", "Body text"],
  ["text-sm text-slate", "Labels and notes"],
];

// Every condition once, so the full key is visible.
const demoPanels = Object.fromEntries(Object.keys(PANELS).map((k, i) => [k, PANEL_CONDITIONS[i % PANEL_CONDITIONS.length]])) as Inspection["panels"];

export default function DesignSystem() {
  requirePreview();
  return (
    <>
      <AdminHeading title="Design system">The shared parts every public and admin screen is built from.</AdminHeading>
      <div className="space-y-5">
        <Block title="Colour">
          <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
            {COLORS.map(([name, hex, use]) => (
              <li key={name}>
                <div className="h-20 rounded-md border" style={{ background: hex }} />
                <p className="mt-2 text-sm font-bold">
                  {name} <span className="font-normal text-slate">{hex}</span>
                </p>
                <p className="text-sm text-slate">{use}</p>
              </li>
            ))}
          </ul>
        </Block>
        <Block title="Type: Manrope">
          <ul className="space-y-4 overflow-hidden">
            {TYPE.map(([cls, name]) => (
              <li key={name} className={cls}>
                {name}
              </li>
            ))}
          </ul>
        </Block>
        <Block title="Buttons">
          <div className="flex flex-wrap items-center gap-3">
            <Button>Main action</Button>
            <Button variant="gold">Highlighted action</Button>
            <Button variant="outline">Second action</Button>
            <Button variant="ghost">Quiet action</Button>
            <Button variant="danger">Delete</Button>
            <Button disabled>Unavailable</Button>
          </div>
        </Block>
        <Block title="Form fields">
          <div className="grid gap-5 sm:grid-cols-3">
            <Field id="ds-a" label="Normal" hint="Helpful note under the field">
              <Input id="ds-a" aria-describedby="ds-a-note" placeholder="Example" />
            </Field>
            <Field id="ds-b" label="With an error" required error="Enter the chassis number">
              <Input id="ds-b" aria-invalid aria-describedby="ds-b-note" />
            </Field>
            <Field id="ds-c" label="Choice">
              <Select id="ds-c">
                <option>Automatic</option>
                <option>Manual</option>
              </Select>
            </Field>
          </div>
        </Block>
        <Block title="Status and badges">
          <div className="flex flex-wrap gap-2">
            {VEHICLE_STATUSES.map((s) => (
              <StatusBadge key={s} status={s} />
            ))}
            <Badge tone="danger">No inspection</Badge>
          </div>
        </Block>
        <Block title="Inspection panel map">
          <PanelMap panels={demoPanels} className="max-w-2xl" />
        </Block>
        <Block title="Loading state">
          <div className="max-w-sm">
            <VehicleCardSkeleton />
          </div>
        </Block>
      </div>
    </>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border bg-white p-5 sm:p-7">
      <h2 className="mb-5 text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}
