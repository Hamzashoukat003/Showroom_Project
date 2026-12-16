import { Download, ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { BackLink } from "@/components/admin/back-link";
import { Panel } from "@/components/admin/parts";
import { PlatformIcon } from "@/components/admin/platform-icon";
import { CopyText, JobButtons, PostedForm } from "@/components/admin/social-forms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { mediaUrl } from "@/lib/data/showroom-api";
import { dateTime } from "@/lib/staff/crm-fields";
import { can } from "@/lib/staff/roles";
import { requireStaff } from "@/lib/staff/session";
import { getOverview, getPost, type Job } from "@/lib/staff/social";
import { jobStatus, MANUAL_POST_URL, PLATFORM_NAME, PLATFORM_ORDER } from "@/lib/staff/social-fields";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { role } = await requireStaff();
  if (!can.social(role)) return { title: "Post" };
  return { title: `Post: ${(await getPost((await params).id)).vehicle.name}` };
}

const EVENTS: Record<string, string> = {
  created: "Sent to the platform",
  scheduled: "Scheduled",
  published: "Published",
  failed: "Failed",
  failed_unknown_outcome: "No answer from the platform",
  retry_scheduled: "Will try again by itself",
  retry_requested: "Sent again by staff",
  cancelled: "Cancelled",
  posted_manually: "Posted by staff",
};

function History({ job }: { job: Job }) {
  if (!job.logs.length) return null;
  return (
    <details className="text-sm">
      <summary className="cursor-pointer py-1 text-slate">History ({job.logs.length})</summary>
      <ol className="mt-2 space-y-1.5 border-l-2 border-ivory pl-4">
        {job.logs.map((l, i) => {
          const d = l.detail as { error?: string; inMinutes?: number; at?: string; url?: string };
          return (
            <li key={i}>
              <span className="font-semibold">{EVENTS[l.event] ?? l.event}</span> <span className="text-slate">{dateTime(l.at)}</span>
              {d.error && <span className="block text-danger">{d.error}</span>}
              {d.inMinutes !== undefined && <span className="block text-slate">In {d.inMinutes} {d.inMinutes === 1 ? "minute" : "minutes"}</span>}
              {d.at && <span className="block text-slate">For {dateTime(d.at)}</span>}
            </li>
          );
        })}
      </ol>
    </details>
  );
}

export default async function PostPage({ params }: Props) {
  const { id } = await params;
  const { role } = await requireStaff();
  if (!can.social(role)) return <p className="py-8">Social media is for the owner and general managers.</p>;
  const [post, overview] = await Promise.all([getPost(id), getOverview()]);
  const jobs = [...post.jobs].sort((a, b) => PLATFORM_ORDER.indexOf(a.provider) - PLATFORM_ORDER.indexOf(b.provider));
  const photos = post.images.map((i, n) => ({ id: i.id, thumb: mediaUrl(i.thumbPath ?? i.path), full: mediaUrl(i.path), n: n + 1 }));
  const kitText = (jobs.find((j) => j.provider === "facebook") ?? jobs.find((j) => j.provider === "olx") ?? jobs[0])?.caption ?? "";
  const live = post.vehicle.status === "available" || post.vehicle.status === "reserved";
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();

  const photoLinks = (
    <ul className="flex flex-wrap gap-2">
      {photos.map((p) =>
        p.full ? (
          <li key={p.id}>
            <a href={p.full} target="_blank" rel="noreferrer" download className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate/50 px-3 text-sm font-semibold hover:border-ink">
              <Download aria-hidden className="size-4" /> Photo {p.n}
            </a>
          </li>
        ) : null,
      )}
    </ul>
  );

  return (
    <>
      <div className="pt-6">
        <BackLink href="/staff/social">Social media</BackLink>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-4 py-6">
        <div>
          <h1 className="text-2xl font-extrabold sm:text-3xl">{post.vehicle.name}</h1>
          <p className="mt-2 text-sm text-slate">
            Prepared {dateTime(post.createdAt)}. {post.vehicle.price}. {!live && <strong className="text-danger">The car is no longer on the website, so do not post it again.</strong>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <a href={post.link} target="_blank" rel="noreferrer">
              <ExternalLink aria-hidden /> Car on the website
            </a>
          </Button>
          {live && (
            <Button asChild variant="gold">
              <Link href={`/staff/social/new?car=${post.vehicle.id}`}>Post this car again</Link>
            </Button>
          )}
        </div>
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[1fr_22rem]">
        <div className="space-y-5">
          {jobs.map((j) => {
            const s = jobStatus(j.status, j.scheduledAt);
            const name = PLATFORM_NAME[j.provider] ?? j.label;
            const available = overview.providers.find((p) => p.id === j.provider)?.available ?? false;
            const waiting = j.status === "pending" && Date.parse(j.scheduledAt) > now + 60_000;
            return (
              <section key={j.id} aria-label={name} className="min-w-0 rounded-lg border bg-white p-5">
                <div className="flex flex-wrap items-center gap-3">
                  <PlatformIcon id={j.provider} />
                  <div className="grow">
                    <h2 className="font-bold">{name}</h2>
                    {j.accountName && <p className="text-xs text-slate">{j.accountName}</p>}
                  </div>
                  <Badge tone={s.tone}>{s.label}</Badge>
                </div>

                <div className="mt-4 space-y-3 text-sm">
                  {j.status === "published" && (
                    <p>
                      {j.publishedManually ? "Posted by staff" : "Published"}
                      {j.publishedAt && ` ${dateTime(j.publishedAt)}`}.{" "}
                      {j.externalUrl ? (
                        <a href={j.externalUrl} target="_blank" rel="noreferrer" className="font-semibold underline underline-offset-4">
                          Open the post
                        </a>
                      ) : (
                        <span className="text-slate">The platform gave no link. Its post number is {j.externalId}.</span>
                      )}
                    </p>
                  )}
                  {waiting && <p>Scheduled for {dateTime(j.scheduledAt)} (Pakistan time).</p>}
                  {j.status === "pending" && !waiting && <p>Waiting to be sent. {j.lastError && `Last try: ${j.lastError}`}</p>}
                  {j.status === "processing" && <p>Being sent now. Reload in a minute.</p>}
                  {j.status === "failed" && (
                    <p className="rounded-md bg-danger-soft px-3 py-2 text-danger">
                      <strong>Not published.</strong> {j.lastError ?? "The platform refused it."}
                      {j.lastError?.startsWith("Outcome unknown") ? "" : " Fix the cause, then try again."}
                    </p>
                  )}
                  {j.status === "cancelled" && <p className="text-slate">Cancelled; nothing was posted.</p>}

                  {j.status === "manual_action_required" && (
                    <ol className="list-decimal space-y-4 pl-5">
                      <li>
                        <p className="mb-2">Copy the listing text. Its first line is the OLX title.</p>
                        <CopyText text={j.caption} label="Copy the OLX text" />
                      </li>
                      <li>
                        <p className="mb-2">Save the photos to upload them.</p>
                        {photoLinks}
                      </li>
                      <li>
                        <p className="mb-2">Post it on OLX, signed in as the showroom.</p>
                        <Button asChild size="sm" variant="outline">
                          <a href={MANUAL_POST_URL.olx} target="_blank" rel="noreferrer">
                            <ExternalLink aria-hidden /> Open OLX
                          </a>
                        </Button>
                      </li>
                      <li>
                        <p className="mb-2">Paste the address of your new OLX listing here.</p>
                        <PostedForm id={j.id} />
                      </li>
                    </ol>
                  )}

                  <JobButtons id={j.id} name={name} canRetry={j.status === "failed" && available && live} canCancel={["draft", "pending", "failed", "manual_action_required"].includes(j.status)} />
                  <details>
                    <summary className="cursor-pointer py-1 text-slate">Text posted</summary>
                    <p className="mt-2 rounded-md bg-paper p-3 whitespace-pre-line">{j.caption}</p>
                  </details>
                  <History job={j} />
                </div>
              </section>
            );
          })}
        </div>

        <div className="space-y-5">
          <Panel title="Photos">
            <ul className="grid grid-cols-3 gap-2">
              {photos.map((p) =>
                p.thumb ? (
                  <li key={p.id}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.thumb} alt={`Photo ${p.n}`} className="aspect-[4/3] w-full rounded-sm object-cover" />
                  </li>
                ) : null,
              )}
            </ul>
          </Panel>
          {live && (
            <Panel title="Facebook Marketplace" note="Meta does not let showrooms publish here automatically. Post it yourself in three steps.">
              <ol className="list-decimal space-y-4 pl-5 text-sm">
                <li>
                  <p className="mb-2">Copy the description.</p>
                  <CopyText text={kitText} label="Copy the description" />
                </li>
                <li>
                  <p className="mb-2">Save the photos.</p>
                  {photoLinks}
                </li>
                <li>
                  <p className="mb-2">Open Marketplace, choose Vehicle, and fill in the year, make, model and price ({post.vehicle.price ?? "on request"}).</p>
                  <Button asChild size="sm" variant="outline">
                    <a href={MANUAL_POST_URL.marketplace} target="_blank" rel="noreferrer">
                      <ExternalLink aria-hidden /> Open Marketplace
                    </a>
                  </Button>
                </li>
              </ol>
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}
