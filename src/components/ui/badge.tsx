import type { VehicleStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

const tones = {
  ink: "bg-ink text-ivory",
  gold: "bg-gold text-ink",
  good: "bg-good-soft text-good",
  warn: "bg-warn-soft text-gold-deep",
  danger: "bg-danger-soft text-danger",
  neutral: "bg-slate/12 text-ink-3",
};
export type Tone = keyof typeof tones;

export function Badge({ tone = "neutral", className, ...props }: React.ComponentProps<"span"> & { tone?: Tone }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-sm px-2 py-1 text-xs leading-none font-semibold whitespace-nowrap [&_svg]:size-3.5", tones[tone], className)} {...props} />;
}

const statusTone: Record<VehicleStatus, Tone> = {
  Draft: "neutral",
  "Under Inspection": "warn",
  "Ready for Sale": "gold",
  Published: "good",
  Reserved: "warn",
  Sold: "ink",
  Archived: "neutral",
};

export function StatusBadge({ status }: { status: VehicleStatus }) {
  return <Badge tone={statusTone[status]}>{status}</Badge>;
}
