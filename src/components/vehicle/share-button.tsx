"use client";

import { Check, Share2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export function ShareButton({ title }: { title: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  async function share() {
    const url = window.location.origin + window.location.pathname;
    try {
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
        await navigator.share({ title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setState("copied");
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      setState("failed");
    }
    setTimeout(() => setState("idle"), 3000);
  }

  return (
    <Button variant="outline" onClick={share} aria-live="polite">
      {state === "copied" ? <Check /> : <Share2 />}
      {state === "copied" ? "Link copied" : state === "failed" ? "Could not copy link" : "Share"}
    </Button>
  );
}
