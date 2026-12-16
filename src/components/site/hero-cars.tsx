import Image from "next/image";
import { cn } from "@/lib/utils";

/*
 * Three real cars in a row behind the hero copy, like a forecourt line-up. Photos: Pexels and Unsplash
 * (free for commercial use, no credit required; credited on /credits anyway). Plates and registration
 * stickers are blurred in the files themselves.
 */
const CARS = [
  { src: "/hero/elantra.jpg", name: "Hyundai Elantra", focus: "60% 82%" },
  { src: "/hero/civic.jpg", name: "Honda Civic", focus: "50% 70%" },
  { src: "/hero/corolla.jpg", name: "Toyota Corolla", focus: "80% 72%" },
] as const;

export function HeroCars() {
  return (
    <div aria-hidden className="absolute inset-x-0 top-[46%] bottom-44 sm:top-[38%] sm:bottom-48 lg:top-[32%] lg:bottom-20">
      {/* Phones: one panel, the three cars take turns. Larger screens: all three side by side. */}
      <div className="grid h-full grid-cols-1 gap-0.5 sm:grid-cols-3">
        {CARS.map((car, i) => (
          <div
            key={car.src}
            className={cn("relative overflow-hidden bg-ink-2", "max-sm:col-start-1 max-sm:row-start-1 max-sm:animate-[hero-turn_15s_infinite] max-sm:opacity-0 motion-reduce:max-sm:animate-none", i === 0 && "motion-reduce:max-sm:opacity-100")}
            style={{ animationDelay: `${i * 5}s` }}
          >
            {/* CSS, not JavaScript: the rise starts with the first paint, and the photo is never transparent, so it counts as shown at once. */}
            <div className="absolute inset-0 animate-[hero-rise_1.1s_cubic-bezier(0.16,1,0.3,1)_both] motion-reduce:animate-none" style={{ animationDelay: `${0.1 + i * 0.12}s` }}>
              <Image src={car.src} alt="" fill preload={i === 0} sizes="(min-width: 640px) 34vw, 100vw" className="object-cover" style={{ objectPosition: car.focus }} />
            </div>
            <span className="absolute bottom-3 left-3 rounded-sm bg-ink/70 px-2 py-1 text-xs font-semibold tracking-wide text-ivory backdrop-blur-sm lg:bottom-16 lg:left-4">{car.name}</span>
          </div>
        ))}
      </div>
      {/* Fade into the dark backdrop behind the headline, so the text never sits on a busy photo. */}
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_bottom,var(--color-ink)_0%,color-mix(in_oklab,var(--color-ink)_75%,transparent)_12%,transparent_32%)] lg:bg-[linear-gradient(to_bottom,var(--color-ink)_0%,var(--color-ink)_28%,color-mix(in_oklab,var(--color-ink)_55%,transparent)_42%,transparent_58%)]" />
    </div>
  );
}
