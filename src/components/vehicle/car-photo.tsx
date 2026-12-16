import { ImageOff } from "lucide-react";
import Image, { type ImageProps } from "next/image";

/** Fills its parent. A car without photos says so instead of showing a stand-in picture. */
export function CarPhoto({ src, alt, ...props }: Omit<ImageProps, "src" | "fill"> & { src: string | undefined }) {
  if (src) return <Image src={src} alt={alt} fill {...props} />;
  return (
    <div className="absolute inset-0 grid place-items-center bg-ink-3 text-ivory">
      <p className="flex flex-col items-center gap-2 text-sm font-medium">
        <ImageOff aria-hidden className="size-6 text-gold" /> Photos coming soon
      </p>
    </div>
  );
}
