import { PANELS, type Inspection, type PanelCondition, type PanelKey } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * The car opened out flat, front facing left, with each panel filled by its paint condition.
 * Patterns back up the colours so the map also works in greyscale and print.
 */
const SHAPES: Record<Exclude<PanelKey, "pillars">, string> = {
  frontBumper: "M44 96 Q18 170 44 244 L62 238 Q42 170 62 102 Z",
  bonnet: "M68 104 Q52 170 68 236 L176 226 Q168 170 176 114 Z",
  roof: "M236 116 Q230 170 236 224 L378 224 Q384 170 378 116 Z",
  boot: "M438 114 Q446 170 438 226 L528 234 Q542 170 528 106 Z",
  rearBumper: "M534 102 Q552 170 534 238 L552 244 Q576 170 552 96 Z",
  frontRightFender: "M66 92 L178 102 L184 46 L158 40 A34 34 0 0 0 92 44 L64 58 Z",
  frontRightDoor: "M184 102 L302 102 L302 36 L190 40 Z",
  rearRightDoor: "M308 102 L412 102 L408 60 Q400 42 384 36 L308 36 Z",
  rearRightFender: "M418 102 L532 92 L538 56 L500 44 A34 34 0 0 0 434 40 L412 46 Z",
  frontLeftFender: "M66 248 L178 238 L184 294 L158 300 A34 34 0 0 1 92 296 L64 282 Z",
  frontLeftDoor: "M184 238 L302 238 L302 304 L190 300 Z",
  rearLeftDoor: "M308 238 L412 238 L408 280 Q400 298 384 304 L308 304 Z",
  rearLeftFender: "M418 238 L532 248 L538 284 L500 296 A34 34 0 0 1 434 300 L412 294 Z",
};

const FILL: Record<PanelCondition, string> = {
  Original: "#ffffff",
  Repainted: "var(--color-gold)",
  Shower: "url(#panel-shower)",
  Replaced: "var(--color-slate)",
  "Minor damage": "url(#panel-minor)",
  Damaged: "var(--color-danger)",
  "Not inspected": "url(#panel-unknown)",
};

export const MEANING: Record<PanelCondition, string> = {
  Original: "Factory paint",
  Repainted: "Full respray of the panel",
  Shower: "Light colour coat over factory paint",
  Replaced: "Panel changed",
  "Minor damage": "Small dent or scratches",
  Damaged: "Visible damage",
  "Not inspected": "Not checked",
};

const CONDITIONS = Object.keys(MEANING) as PanelCondition[];

export function PanelMap({ panels, dark, className }: { panels: Inspection["panels"]; dark?: boolean; className?: string }) {
  const keys = Object.keys(panels) as PanelKey[];
  const used = CONDITIONS.filter((c) => keys.some((k) => panels[k] === c));
  const changed = keys.filter((k) => panels[k] !== "Original");
  const label = changed.length ? `Panel map. ${changed.map((k) => `${PANELS[k]}: ${panels[k]}`).join(". ")}. All other panels are original.` : "Panel map. Every panel is original.";

  return (
    <figure className={className}>
      <svg viewBox="0 0 596 340" role="img" aria-label={label} className="h-auto w-full">
        <defs>
          <pattern id="panel-shower" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="8" height="8" fill="#fff" />
            <rect width="4" height="8" fill="var(--color-gold)" />
          </pattern>
          <pattern id="panel-minor" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
            <rect width="8" height="8" fill="#fff" />
            <rect width="3" height="8" fill="var(--color-danger)" />
          </pattern>
          <pattern id="panel-unknown" width="8" height="8" patternUnits="userSpaceOnUse">
            <rect width="8" height="8" fill="var(--color-ivory)" />
            <circle cx="4" cy="4" r="1.2" fill="var(--color-slate)" />
          </pattern>
        </defs>
        {/* Windscreen and rear window, for orientation */}
        <path d="M182 114 Q174 170 182 226 L230 222 Q224 170 230 118 Z M384 118 Q390 170 384 222 L432 226 Q440 170 432 114 Z" fill={dark ? "#2a363f" : "#c9d0d2"} />
        {(Object.keys(SHAPES) as (keyof typeof SHAPES)[]).map((k) => (
          <path key={k} d={SHAPES[k]} fill={FILL[panels[k]]} stroke={dark ? "#101820" : "var(--color-slate)"} strokeWidth={dark ? 0 : 1.25} strokeLinejoin="round">
            <title>{`${PANELS[k]}: ${panels[k]}`}</title>
          </path>
        ))}
        <g fontSize="13" fontWeight="600" fill={dark ? "#a9b4b8" : "#52636a"} textAnchor="middle">
          <text x="298" y="20">Right side</text>
          <text x="298" y="334">Left side</text>
          <text x="14" y="170" transform="rotate(-90 14 170)">Front</text>
          <text x="588" y="170" transform="rotate(-90 588 170)">Rear</text>
        </g>
      </svg>
      <figcaption className={cn("mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm", dark ? "text-ivory/85" : "text-ink-3")}>
        {used.map((c) => (
          <span key={c} className="inline-flex items-center gap-2">
            <svg width="16" height="16" aria-hidden>
              <rect x="0.5" y="0.5" width="15" height="15" rx="2" fill={FILL[c]} stroke="var(--color-slate)" />
            </svg>
            <span>
              <strong className="font-semibold">{c}</strong>, {MEANING[c].toLowerCase()}
            </span>
          </span>
        ))}
      </figcaption>
    </figure>
  );
}
