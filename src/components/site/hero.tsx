"use client";

import { ArrowUpRight, Search } from "lucide-react";
import * as motion from "motion/react-client";
import { MotionConfig } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { QuickSearch } from "./quick-search";
import type { Facets } from "@/lib/data/vehicles";
import car from "../../../public/hero/civic-cutout.webp";

const LINES = ["Find your", "next drive."];
const ease = [0.16, 1, 0.3, 1] as const;

/*
 * A plain dark studio with a black Civic, the headline top left
 * and the buttons bottom right. On phones the same parts stack. The Civic is a stock photo (see the
 * credits page), cut out for this banner only; the photos on the car pages are shown as uploaded.
 */
export function Hero({ makes, total }: { makes: Facets["makes"]; total: number }) {
  return (
    <MotionConfig reducedMotion="user">
      <section className="on-dark relative isolate overflow-hidden bg-[#07090b] text-ivory">
        <div className="relative lg:h-[clamp(38rem,min(calc(100svh-6rem),66vw),60rem)]">
          {/* Back wall light, then the floor. */}
          <div aria-hidden className="absolute inset-0 -z-20 bg-[radial-gradient(80%_34%_at_50%_24%,#5f6972_0%,#2b3238_50%,transparent_100%)] lg:bg-[radial-gradient(60%_58%_at_52%_40%,#66707a_0%,#2b3238_48%,transparent_100%)]" />
          <div aria-hidden className="absolute inset-x-0 top-[44%] bottom-0 -z-20 bg-[linear-gradient(to_bottom,transparent,#14181c_12%,#07090b_85%)] lg:top-[58%]" />

          <div className="shell relative z-10 pt-6 lg:absolute lg:inset-x-0 lg:top-[6%] lg:pt-0">
            <h1 className="text-[clamp(2.5rem,10vw,4rem)] leading-[1.02] font-extrabold tracking-[-0.04em] lg:text-[clamp(2.75rem,4.2vw,4.25rem)]">
              {LINES.map((line, i) => (
                <span key={line} className="-mb-[0.14em] block overflow-hidden pb-[0.14em]">
                  <motion.span className="block" initial={{ y: "110%" }} animate={{ y: 0 }} transition={{ duration: 1.1, delay: 0.1 + i * 0.12, ease }}>
                    {line}
                  </motion.span>
                </span>
              ))}
            </h1>
          </div>

          <div className="relative pt-4 lg:absolute lg:inset-0 lg:pt-0">
            <motion.div
              initial={{ x: 60 }}
              animate={{ x: 0 }}
              transition={{ duration: 1.2, ease }}
              className="relative mx-auto w-[94%] max-w-3xl lg:absolute lg:right-0 lg:left-[14vw] lg:top-[14%] lg:bottom-[22%] lg:w-auto lg:max-w-none"
            >
              <div className="relative mx-auto lg:h-full lg:w-fit">
                {/* The car's shadow on the floor. */}
                <div aria-hidden className="absolute inset-x-[2%] -bottom-[4%] h-[20%] rounded-[50%] bg-black/90 blur-xl" />
                <div aria-hidden className="absolute top-[68%] left-[-3%] h-[16%] w-[34%] rotate-[14deg] rounded-[50%] bg-black/80 blur-lg" />
                <Image
                  src={car}
                  alt="Black Honda Civic"
                  preload
                  fetchPriority="high"
                  quality={90}
                  sizes="(min-width: 1024px) 60vw, 94vw"
                  className="relative h-auto w-full lg:h-full lg:w-auto lg:max-w-none"
                />
              </div>
            </motion.div>
          </div>

          <div className="shell relative pt-8 pb-8 lg:absolute lg:inset-x-0 lg:bottom-0 lg:flex lg:justify-end lg:pt-0">
            <div className="lg:shrink-0">
              <p className="max-w-md leading-relaxed text-ivory/85">
                {total > 0 && `${total} ${total === 1 ? "car" : "cars"} in stock. `}Clear prices, and inspection reports that show which panels are original.
              </p>
              <div className="mt-5 flex flex-wrap gap-3 lg:flex-nowrap">
                <Button asChild variant="gold" size="lg" className="rounded-full px-6">
                  <Link href="/cars">
                    Explore inventory <ArrowUpRight aria-hidden />
                  </Link>
                </Button>
                <Button asChild variant="outline-dark" size="lg" className="rounded-full border-gold/70 px-6 hover:border-gold">
                  <Link href="/contact">
                    Contact showroom <ArrowUpRight aria-hidden className="text-gold" />
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </div>
        <div className="shell relative pb-6 lg:pb-8">
          <QuickSearch makes={makes} icon={<Search />} />
        </div>
      </section>
    </MotionConfig>
  );
}
