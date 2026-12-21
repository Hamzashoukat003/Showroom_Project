import Image from "next/image";

/** Logo and name for dark surfaces. The logo has a transparent background. */
export function Brand({ name, logo }: { name: string; logo: string }) {
  return (
    <span className="flex min-w-0 items-center gap-2 max-[359px]:gap-1 sm:gap-3">
      <Image src={logo} alt="" width={160} height={94} className="h-10 w-auto shrink-0 object-contain max-[359px]:h-8" />
      <span className="min-w-0 truncate max-sm:text-[clamp(0.875rem,4.4vw,1.125rem)] max-[359px]:text-xs">{name}</span>
    </span>
  );
}
