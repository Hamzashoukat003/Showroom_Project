import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

const control =
  "w-full rounded-md border border-slate/45 bg-white text-ink transition-colors placeholder:text-slate/80 hover:border-slate disabled:cursor-not-allowed disabled:bg-paper disabled:text-slate aria-invalid:border-danger";

export function Input({ className, ...props }: React.ComponentProps<"input">) {
  return <input className={cn(control, "h-11 px-3 text-base sm:text-sm", className)} {...props} />;
}

export function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return <textarea className={cn(control, "min-h-28 px-3 py-2.5 text-base sm:text-sm", className)} {...props} />;
}

export function Select({ className, children, ...props }: React.ComponentProps<"select">) {
  return (
    <span className="relative block">
      <select className={cn(control, "h-11 appearance-none truncate pr-9 pl-3 text-base sm:text-sm", className)} {...props}>
        {children}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-slate" />
    </span>
  );
}

type FieldProps = {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
};

/** Label, control, hint and error as one unit. Give the control the same id and aria-describedby={`${id}-note`}. */
export function Field({ id, label, hint, error, required, className, children }: FieldProps) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
        {required && <span className="text-danger"> *</span>}
      </label>
      {children}
      {(error || hint) && (
        <p id={`${id}-note`} className={cn("text-xs", error ? "font-medium text-danger" : "text-slate")}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
}
