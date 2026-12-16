import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="shell py-24">
      <h1 className="text-4xl font-extrabold">We could not find that page</h1>
      <p className="mt-3 max-w-md text-ink-3">If you followed a link to a car, it may have been sold or taken off the site.</p>
      <Button asChild className="mt-6"><Link href="/cars">See all cars</Link></Button>
    </main>
  );
}
