import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { AdminHeading, Panel } from "@/components/admin/parts";
import { PlatformIcon } from "@/components/admin/platform-icon";
import { ConnectTest, Disconnect } from "@/components/admin/social-forms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { carName, getCars } from "@/lib/staff/cars";
import { dateTime } from "@/lib/staff/crm-fields";
import { can } from "@/lib/staff/roles";
import { requireStaff } from "@/lib/staff/session";
import { getOverview, getPosts, type Platform } from "@/lib/staff/social";
import { jobStatus, PLATFORM_NAME, PLATFORM_ORDER } from "@/lib/staff/social-fields";

export const metadata: Metadata = { title: "Social media" };

/** What each platform needs before it can be connected, in the showroom's words. */
const NEEDS: Record<string, string> = {
  instagram: "Needs an Instagram Professional account linked to your Facebook Page, and a Meta developer app approved for Instagram publishing.",
  facebook: "Needs your Facebook Page and a Meta developer app approved for Page publishing.",
  tiktok: "Needs a TikTok developer app approved for posting.",
  x: "Needs a paid X developer account.",
};

function platformState(p: Platform, connected: boolean) {
  if (p.mode === "manual") return { label: "You post, we prepare", tone: "gold" as const };
  if (connected) return { label: "Connected", tone: "good" as const };
  return { label: "Not connected", tone: "neutral" as const };
}

export default async function SocialPage() {
  const { role } = await requireStaff();
  if (!can.social(role)) return <AdminHeading title="Social media">Social media is for the owner and general managers.</AdminHeading>;
  const [overview, posts, listed] = await Promise.all([getOverview(), getPosts(), getCars({ status: "active" })]);
  const cars = listed.items.filter((c) => c.status === "available" || c.status === "reserved");
  const providers = [...overview.providers].sort((a, b) => PLATFORM_ORDER.indexOf(a.id) - PLATFORM_ORDER.indexOf(b.id));
  const main = providers.filter((p) => ["instagram", "facebook", "olx", "sandbox"].includes(p.id));
  const later = providers.filter((p) => !main.includes(p));

  return (
    <>
      <AdminHeading title="Social media">Share listed cars to Instagram, Facebook and OLX from one place. A car stays on your website whatever happens on social media.</AdminHeading>

      <section className="mb-5 rounded-lg border bg-white p-5">
        <h2 className="font-bold">Share a car</h2>
        {cars.length ? (
          <Form action="/staff/social/new" className="mt-3 flex flex-wrap items-center gap-2">
            <div className="w-full max-w-md">
              <Select name="car" aria-label="Car to share" required defaultValue="">
                <option value="" disabled>
                  Choose a car on the website…
                </option>
                {cars.map((c) => (
                  <option key={c.id} value={c.id}>
                    {carName(c)}
                    {c.status === "reserved" ? " (reserved)" : ""}
                  </option>
                ))}
              </Select>
            </div>
            <Button type="submit" variant="gold">
              Prepare a post
            </Button>
          </Form>
        ) : (
          <p className="mt-2 text-sm text-slate">No car is on the website yet. Publish a car first; only listed cars can be shared.</p>
        )}
      </section>

      <div className="grid items-start gap-5 xl:grid-cols-[1fr_24rem]">
        <Panel title="Recent posts" note="The newest 50.">
          {posts.length === 0 ? (
            <p className="text-sm text-slate">Nothing posted yet.</p>
          ) : (
            <ul className="divide-y border-y">
              {posts.map((p) => (
                <li key={p.id} className="relative flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 hover:bg-paper">
                  <div className="min-w-0">
                    <Link href={`/staff/social/${p.id}`} className="font-semibold after:absolute after:inset-0">
                      {p.vehicleName}
                    </Link>
                    <p className="text-xs text-slate">{dateTime(p.createdAt)}</p>
                  </div>
                  <ul className="flex flex-wrap gap-2">
                    {(p.jobs ?? []).map((j) => {
                      const s = jobStatus(j.status, j.scheduledAt);
                      return (
                        <li key={j.id} className="flex items-center gap-1.5">
                          <PlatformIcon id={j.provider} className="size-6 rounded-sm [&_svg]:size-3.5" />
                          <Badge tone={s.tone}>
                            <span className="sr-only">{PLATFORM_NAME[j.provider] ?? j.provider}: </span>
                            {s.label}
                          </Badge>
                        </li>
                      );
                    })}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <div className="space-y-5">
          <Panel title="Platforms">
            <ul className="space-y-4">
              {main.map((p) => {
                const account = overview.accounts.find((a) => a.provider === p.id);
                const st = platformState(p, account?.status === "connected");
                return (
                  <li key={p.id} className="flex gap-3 text-sm">
                    <PlatformIcon id={p.id} />
                    <div className="min-w-0 grow space-y-1">
                      <p className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                        {PLATFORM_NAME[p.id] ?? p.label} <Badge tone={st.tone}>{st.label}</Badge>
                      </p>
                      {account && <p className="text-slate">{account.displayName ?? account.externalAccountId}</p>}
                      {account?.lastError && <p className="text-danger">{account.lastError}</p>}
                      {p.mode === "manual" && <p className="text-slate">OLX Pakistan offers no publishing access to showrooms, so the listing is prepared here and you post it on OLX, then paste its link back.</p>}
                      {p.mode === "api" && !p.available && <p className="text-slate">{NEEDS[p.id] ?? p.status}</p>}
                      {p.id === "sandbox" && <p className="text-slate">Only on this practice copy. Pretends to post, so you can try every step safely. Add #fail to a text to see a failure.</p>}
                      {account ? <Disconnect id={account.id} name={PLATFORM_NAME[p.id] ?? p.label} /> : p.id === "sandbox" && p.available ? <ConnectTest /> : null}
                    </div>
                  </li>
                );
              })}
              <li className="flex gap-3 text-sm">
                <PlatformIcon id="facebook" />
                <div className="space-y-1">
                  <p className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                    Facebook Marketplace <Badge tone="gold">You post, we prepare</Badge>
                  </p>
                  <p className="text-slate">Meta does not let showrooms publish to Marketplace through its Page tools. Every post has a Marketplace kit: the text to copy, the photos and a button that opens Marketplace.</p>
                </div>
              </li>
            </ul>
          </Panel>
          {later.length > 0 && (
            <Panel title="Also possible later">
              <ul className="space-y-2 text-sm">
                {later.map((p) => (
                  <li key={p.id} className="flex items-center gap-3">
                    <PlatformIcon id={p.id} className="size-7" />
                    <span>
                      <span className="font-semibold">{PLATFORM_NAME[p.id] ?? p.label}.</span> <span className="text-slate">{NEEDS[p.id] ?? p.status}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}
