import { ChevronDown, CircleAlert, CircleCheck, CircleMinus, TriangleAlert } from "lucide-react";
import { shortDate } from "@/lib/format";
import { PANELS, type Check, type Inspection, type PanelKey } from "@/lib/types";
import { PanelMap } from "./panel-map";

const ICONS = {
  Good: [CircleCheck, "text-good"],
  Verified: [CircleCheck, "text-good"],
  Fair: [CircleAlert, "text-gold-deep"],
  Pending: [CircleAlert, "text-gold-deep"],
  "Needs attention": [TriangleAlert, "text-danger"],
  "Fault found": [TriangleAlert, "text-danger"],
  "Not applicable": [CircleMinus, "text-slate"],
  "Not inspected": [CircleMinus, "text-slate"],
} as const;

function Row({ label, value, note }: { label: string; value: keyof typeof ICONS; note?: string }) {
  const [Icon, tone] = ICONS[value];
  return (
    <li className="py-2.5 text-sm">
      <span className="flex items-center justify-between gap-4">
        <span>{label}</span>
        <span className={`inline-flex shrink-0 items-center gap-1.5 font-semibold ${tone}`}>
          <Icon aria-hidden className="size-4" /> {value}
        </span>
      </span>
      {note && <span className="mt-0.5 block text-slate">{note}</span>}
    </li>
  );
}

function verdict(checks: Check[]) {
  const faults = checks.filter((c) => c.result === "Fault found").length;
  const attention = checks.filter((c) => c.result === "Needs attention").length;
  const fair = checks.filter((c) => c.result === "Fair").length;
  const unchecked = checks.filter((c) => c.result === "Not inspected").length;
  if (faults) return `${faults} ${faults === 1 ? "fault" : "faults"} found`;
  if (attention) return `${attention} ${attention === 1 ? "needs" : "need"} attention`;
  if (fair) return `${fair} to watch`;
  if (unchecked) return unchecked === checks.length ? "Not inspected" : `${unchecked} not inspected`;
  return "No faults found";
}

function Section({ title, summary, open, children }: { title: string; summary: string; open?: boolean; children: React.ReactNode }) {
  return (
    <details open={open} className="group border-b">
      <summary className="flex items-center justify-between gap-4 py-4 text-lg font-bold">
        {title}
        <span className="flex items-center gap-3 text-sm font-medium text-slate">
          {summary}
          <ChevronDown aria-hidden className="size-4 text-ink transition-transform group-open:rotate-180" />
        </span>
      </summary>
      <div className="pb-5">{children}</div>
    </details>
  );
}

const twoColumns = "grid gap-x-10 divide-y border-t sm:grid-cols-2 sm:[&>li:nth-child(2)]:border-t-0";

export function InspectionReport({ report: r }: { report: Inspection }) {
  const keys = Object.keys(r.panels) as PanelKey[];
  const { total, original, unchecked } = r.panelCount ?? {
    total: keys.length,
    original: keys.filter((k) => r.panels[k] === "Original").length,
    unchecked: keys.filter((k) => r.panels[k] === "Not inspected").length,
  };
  const applicable = r.documents.filter((d) => d.status !== "Not applicable");
  const verified = applicable.filter((d) => d.status === "Verified").length;
  const changed = total - original - unchecked;
  const panelSummary = [changed && `${changed} not original`, unchecked && `${unchecked} not inspected`].filter(Boolean).join(", ") || "All original";
  const headline: [string, string | null][] = [
    ["Overall", r.overall],
    ["Original panels", `${original} of ${total}`],
    ["Documents verified", applicable.length ? `${verified} of ${applicable.length}` : null],
    ["Report date", shortDate(r.inspectedOn)],
  ];
  const withIssues = (checks: Check[]) => [...checks].sort((a, b) => rank(a) - rank(b));

  return (
    <div className="rounded-lg bg-white p-5 sm:p-8">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-5 border-b pb-6 sm:grid-cols-4">
        {headline.filter(([, v]) => v).map(([k, v]) => (
          <div key={k}>
            <dt className="text-sm text-slate">{k}</dt>
            <dd className="mt-0.5 text-lg font-extrabold">{v}</dd>
          </div>
        ))}
      </dl>
      {r.remarks && <p className="max-w-prose pt-6 leading-relaxed">{r.remarks}</p>}

      <h3 className="mt-6 mb-4 text-lg font-bold">Body panels</h3>
      <PanelMap panels={r.panels} className="mx-auto max-w-2xl" />

      <div className="mt-8 border-t">
        <Section title="Panel list" summary={panelSummary}>
          <ul className={twoColumns}>
            {keys.map((k) => (
              <li key={k} className="flex justify-between gap-4 py-2.5 text-sm">
                {PANELS[k]} <span className="font-semibold">{r.panels[k]}</span>
              </li>
            ))}
          </ul>
        </Section>
        <Section title="Mechanical" summary={verdict(r.mechanical)}>
          <ul className={twoColumns}>
            {withIssues(r.mechanical).map((c) => (
              <Row key={c.item} label={c.item} value={c.result} note={c.note} />
            ))}
          </ul>
        </Section>
        {r.interior.length > 0 && (
          <Section title="Interior" summary={verdict(r.interior)}>
            <ul className={twoColumns}>
              {withIssues(r.interior).map((c) => (
                <Row key={c.item} label={c.item} value={c.result} note={c.note} />
              ))}
            </ul>
          </Section>
        )}
        {r.tyres.length > 0 && (
          <Section title="Tyres" summary={`Lowest tread ${Math.min(...r.tyres.map((t) => t.treadPercent))}%`}>
            <ul className="divide-y border-t">
              {r.tyres.map((t) => (
                <li key={t.position} className="grid grid-cols-[6rem_1fr_3rem] items-center gap-4 py-3 text-sm">
                  {t.position}
                  <span aria-hidden className="h-2 overflow-hidden rounded-sm bg-slate/15">
                    <span className="block h-full rounded-sm bg-slate" style={{ width: `${t.treadPercent}%` }} />
                  </span>
                  <span className="text-right font-semibold">{t.treadPercent}%</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-slate">Estimated tread remaining.</p>
          </Section>
        )}
        {r.documents.length > 0 && (
          <Section title="Documents" summary={verified === applicable.length ? "All verified" : `${applicable.length - verified} pending`}>
            <ul className={twoColumns}>
              {r.documents.map((d) => (
                <Row key={d.item} label={d.item} value={d.status} />
              ))}
            </ul>
          </Section>
        )}
      </div>
    </div>
  );
}

const rank = (c: Check) => ["Fault found", "Needs attention", "Fair", "Not inspected", "Good", "Not applicable"].indexOf(c.result);
