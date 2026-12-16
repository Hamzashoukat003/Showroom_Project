import { FlaskConical } from "lucide-react";
import { cn } from "@/lib/utils";

/* Simple marks so staff can tell the platforms apart at a glance. Each is drawn here, not copied from a brand kit. */

const BG: Record<string, string> = { facebook: "bg-[#1877F2]", instagram: "bg-[linear-gradient(45deg,#F58529,#DD2A7B_55%,#8134AF)]", olx: "bg-[#002F34]", tiktok: "bg-ink", x: "bg-ink", sandbox: "bg-slate" };

export function PlatformIcon({ id, className }: { id: string; className?: string }) {
  return (
    <span aria-hidden className={cn("inline-flex size-9 shrink-0 items-center justify-center rounded-md text-white [print-color-adjust:exact]", BG[id] ?? "bg-slate", className)}>
      {id === "facebook" ? (
        <svg viewBox="0 0 24 24" className="size-5" fill="currentColor">
          <path d="M13.5 21v-7.5h2.6l.4-3h-3V8.6c0-.9.3-1.5 1.6-1.5h1.6V4.4c-.3 0-1.2-.1-2.3-.1-2.3 0-3.9 1.4-3.9 4v2.2H8v3h2.5V21h3z" />
        </svg>
      ) : id === "instagram" ? (
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="4" y="4" width="16" height="16" rx="5" />
          <circle cx="12" cy="12" r="3.6" />
          <circle cx="17.2" cy="6.8" r="0.6" fill="currentColor" />
        </svg>
      ) : id === "olx" ? (
        <span className="text-[0.7rem] font-black tracking-tight">OLX</span>
      ) : id === "sandbox" ? (
        <FlaskConical className="size-5" />
      ) : (
        <span className="text-xs font-black">{id === "x" ? "X" : "TT"}</span>
      )}
    </span>
  );
}
