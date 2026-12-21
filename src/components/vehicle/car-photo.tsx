import { ImageOff } from "lucide-react";
import Image, { type ImageProps } from "next/image";
import { cn } from "@/lib/utils";

/** Shows the whole photo inside its parent, never cropped. A car without photos says so instead of showing a stand-in picture. */
export function CarPhoto({ src, alt, className, ...props }: Omit<ImageProps, "src" | "fill"> & { src: string | undefined }) {
  if (src) return <Image src={src} alt={alt} fill quality={90} className={cn("object-contain", className)} {...props} />;
  return (
    <div className="absolute inset-0 grid place-items-center bg-ink-3 text-ivory">
      <p className="flex flex-col items-center gap-2 text-sm font-medium">
        <ImageOff aria-hidden className="size-6 text-gold" /> Photos coming soon
      </p>
    </div>
  );
}
