import Image from "next/image";

/*
 * One car only: a black Honda Civic, cut out of its photo, standing on the site's own dark gradient with a
 * soft gold glow behind it. Photo: Unsplash (free for commercial use; credited on /credits anyway).
 * The background was removed in the file itself; the front plate is blank.
 */
export function HeroCars() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
      {/* The site's colours: deep ink at the top, a lighter ink band where the car stands. */}
      <div className="absolute inset-0 bg-[radial-gradient(120%_80%_at_70%_100%,var(--color-ink-3)_0%,var(--color-ink-2)_38%,var(--color-ink)_75%)]" />
      {/* Gold glow behind the car. */}
      <div className="absolute right-[-10%] bottom-[8%] h-[55%] w-[90%] rounded-[50%] bg-[radial-gradient(closest-side,color-mix(in_oklab,var(--color-gold)_50%,transparent),transparent)] blur-2xl sm:right-[-4%] lg:right-[2%] lg:w-[62%]" />
      <div className="absolute inset-x-0 top-[53%] bottom-52 sm:top-[42%] sm:bottom-44 lg:top-[18%] lg:bottom-24 lg:left-[44%]">
        <div className="absolute inset-0 animate-[hero-rise_1.1s_cubic-bezier(0.16,1,0.3,1)_both] motion-reduce:animate-none" style={{ animationDelay: "0.15s" }}>
          <Image
            src="/hero/civic-black.webp"
            alt=""
            fill
            preload
            sizes="(min-width: 1024px) 62vw, 100vw"
            className="object-contain object-bottom drop-shadow-[0_30px_40px_rgba(0,0,0,0.65)]"
          />
        </div>
        {/* Floor line under the tyres. */}
        <div className="absolute inset-x-[12%] bottom-0 h-px bg-[linear-gradient(to_right,transparent,color-mix(in_oklab,var(--color-gold)_60%,transparent),transparent)]" />
      </div>
    </div>
  );
}
