import type { Metadata } from "next";
import { InquiryForm } from "@/components/site/inquiry-form";
import { PageHeading } from "@/components/site/sections";
import { getSite } from "@/lib/site";

export async function generateMetadata(): Promise<Metadata> {
  return { title: "Contact us", description: `Get in touch with ${(await getSite()).name}.`, alternates: { canonical: "/contact" } };
}

export default async function Contact() {
  const site = await getSite();
  const rows = ([["Phone", site.phone], ["Email", site.email], ["Address", site.address], ["Opening hours", site.hours]] as const).filter(([, v]) => v);
  return (
    <div className="shell pb-20">
      <PageHeading title="Contact us">Tell us which car you want or what you are looking for. Leave your mobile number and we will call or message you.</PageHeading>
      <div className="grid gap-12 lg:grid-cols-[3fr_2fr]">
        <div className="rounded-lg bg-white p-5 sm:p-8"><InquiryForm kind="contact" whatsapp={site.whatsapp} /></div>
        {rows.length > 0 && (
          <dl className="divide-y self-start border-y">
            {rows.map(([k, v]) => (
              <div key={k} className="py-5"><dt className="text-sm text-slate">{k}</dt><dd className="mt-1 text-lg font-semibold">{v}</dd></div>
            ))}
          </dl>
        )}
      </div>
    </div>
  );
}
