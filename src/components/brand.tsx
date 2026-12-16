import Image from "next/image";

/** Logo and name for dark surfaces. The logo has a transparent background. */
export function Brand({ name, logo }: { name: string; logo: string }) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <Image src={logo} alt="" width={160} height={94} className="h-10 w-auto shrink-0 object-contain" />
      <span className="min-w-0 truncate whitespace-normal">{name}</span>
    </span>
  );
}
