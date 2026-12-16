"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export const PrintButton = () => (
  <Button variant="gold" onClick={() => window.print()}>
    <Printer /> Print or save as PDF
  </Button>
);
