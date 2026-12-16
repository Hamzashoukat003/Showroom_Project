import type { Metadata } from "next";
import { Legal } from "@/components/site/legal";
import { getSite } from "@/lib/site";

export const metadata: Metadata = { title: "Terms and conditions", description: "The terms for using this website and its vehicle listings.", alternates: { canonical: "/terms" } };

/* Draft: the owner must have this reviewed before launch. */
export default async function Terms() {
  const { name } = await getSite();
  return (
    <Legal
      title="Terms and conditions"
      intro={`These terms cover your use of the ${name} website.`}
      sections={[
        ["Listings", "We try to keep every listing accurate and current, but mistakes happen and cars sell. A listing is an invitation to view the car. It is not a binding offer to sell it."],
        ["Prices", "Prices are in Pakistani rupees and may change. Unless the listing says otherwise, they do not include registration, transfer or tax costs."],
        ["Inspection reports", "A report records the car's visible and mechanical condition on the day it was inspected. It is not a warranty and does not confirm ownership or registration. Please inspect the car and check its papers before you pay."],
        ["Reserving and buying", "Sending a form or a message does not reserve a car. Any reservation or sale is agreed directly with us, in writing, at the showroom."],
        ["Selling to us", "An expected price you enter is only information for us. Any offer we make depends on inspecting the car and its papers, and you are free to refuse it."],
        ["Using the website", "Please do not submit false details, try to break the site's security, or copy our photographs and listings without permission."],
        ["Law", "These terms follow the laws of Pakistan."],
      ]}
    />
  );
}
