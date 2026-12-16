"use client";

import { Search } from "lucide-react";
import * as motion from "motion/react-client";
import { MotionConfig } from "motion/react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { HeroCars } from "./hero-cars";
import { QuickSearch } from "./quick-search";
import type { Facets } from "@/lib/data/vehicles";

const LINES = ["Find your", "next drive."];
const ease = [0.16, 1, 0.3, 1] as const;

export function Hero({ makes, total }: { makes: Facets["makes"]; total: number }) {
  return (
    <MotionConfig reducedMotion="user">
      <section className="on-dark relative isolate flex min-h-[calc(100svh-6rem)] flex-col overflow-hidden bg-ink text-ivory lg:min-h-[max(40rem,calc(100svh-6rem))]">
        <HeroCars />
        <div className="shell relative pt-10 sm:pt-14 lg:pt-[8vh]">
          <h1 className="text-glow text-[clamp(3rem,8.2vw,7.5rem)] leading-[0.95] font-black tracking-[-0.05em]">
            {LINES.map((line, i) => (
              <span key={line} className="-mb-[0.14em] block overflow-hidden pb-[0.14em]">
                <motion.span className="block" initial={{ y: "110%" }} animate={{ y: 0 }} transition={{ duration: 1.1, delay: 0.1 + i * 0.12, ease }}>
                  {line}
                </motion.span>
              </span>
            ))}
          </h1>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 0.55 }}>
            <p className="mt-5 max-w-md text-base leading-relaxed font-semibold text-ivory/85 sm:text-lg">
              {total > 0 && `${total} ${total === 1 ? "car" : "cars"} in stock. `}Clear prices, and inspection reports that show which panels are original.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button asChild variant="gold" size="lg">
                <Link href="/cars">Explore inventory</Link>
              </Button>
              <Button asChild variant="outline-dark" size="lg">
                <Link href="/contact">Contact showroom</Link>
              </Button>
            </div>
          </motion.div>
        </div>
        <div className="min-h-[15rem] flex-1 sm:min-h-[20rem] lg:min-h-[11rem]" />
        <div className="shell relative pb-6 lg:pb-8">
          <QuickSearch makes={makes} icon={<Search />} />
        </div>
      </section>
    </MotionConfig>
  );
}
