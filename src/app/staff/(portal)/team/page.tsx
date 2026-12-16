import type { Metadata } from "next";
import { AdminHeading, Panel } from "@/components/admin/parts";
import { AddStaffForm, StaffRow } from "@/components/admin/team-forms";
import { localLogin } from "@/lib/staff/auth-provider";
import { can, ROLES, type Role } from "@/lib/staff/roles";
import { callAs, requireStaff } from "@/lib/staff/session";

export const metadata: Metadata = { title: "Staff and roles" };

type Team = { staff: { userId: string; email: string; role: Role; addedAt: string }[]; limit: number | null; you: string };

export default async function TeamPage() {
  const { access, role } = await requireStaff();
  if (!can.viewTeam(role)) {
    return <AdminHeading title="Staff and roles">Only the owner and the general manager can open this page.</AdminHeading>;
  }
  const { staff, limit, you } = await callAs<Team>(access, "/tenant/staff");
  const owner = can.changeTeam(role);
  return (
    <>
      <AdminHeading title="Staff and roles">
        {staff.length} {staff.length === 1 ? "person has" : "people have"} access{limit ? `, out of ${limit} in your plan` : ""}. {!owner && "Only the owner can make changes."}
      </AdminHeading>
      <div className="grid items-start gap-5 xl:grid-cols-[2fr_1fr]">
        <Panel title="People">
          <ul className="divide-y">
            {staff.map((s) => (
              <StaffRow key={s.userId} person={{ ...s, added: new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "Asia/Karachi" }).format(new Date(s.addedAt)) }} isYou={s.userId === you} canChange={owner} canReset={!localLogin} />
            ))}
          </ul>
        </Panel>
        <div className="grid gap-5">
          {owner && (
            <Panel title="Add a person">
              <AddStaffForm />
            </Panel>
          )}
          <Panel title="What each role can do">
            <dl className="space-y-3 text-sm">
              {Object.values(ROLES).map((r) => (
                <div key={r.label}>
                  <dt className="font-semibold">{r.label}</dt>
                  <dd className="text-slate">{r.can}</dd>
                </div>
              ))}
            </dl>
          </Panel>
        </div>
      </div>
    </>
  );
}
