import type { Metadata } from "next";
import { Legal } from "@/components/site/legal";
import { getSite } from "@/lib/site";

export const metadata: Metadata = { title: "Privacy policy", description: "What this website collects, why, and how to have it removed.", alternates: { canonical: "/privacy" } };

/* Draft: describes what the site does today. The owner must review it, and it must change when the site does. */
export default async function Privacy() {
  const { name, email, phone } = await getSite();
  const contact = [email, phone].filter(Boolean).join(" or ") || "the contact page";
  return (
    <Legal
      title="Privacy policy"
      intro={`How ${name} handles the details you give us on this website.`}
      sections={[
        ["What we collect", "When you send a form we store your name, mobile number and message. If you ask about a car we also store which one. If you are selling a car we store the make, model, year, mileage and price you enter.", "To limit spam, we store a scrambled code made from your internet address. We do not store the address itself."],
        ["What we use it for", "To answer you, to arrange viewings and inspections, and to keep a record of our dealings with you. We do not sell your details."],
        ["Who can see it", `Staff at ${name}, and the companies that host our website and database on our behalf.`, "If you choose to message us on WhatsApp, WhatsApp handles that message under its own privacy policy."],
        ["Cookies", "This website does not use advertising or tracking cookies."],
        ["Seeing or removing your details", `Contact us through ${contact} to see what we hold, correct it, or ask us to delete it. We may have to keep records of completed sales where the law requires it.`],
      ]}
    />
  );
}
