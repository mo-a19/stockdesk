import { UserMinus, X } from "lucide-react";
import type { Metadata } from "next";
import { ConfirmButton } from "@/components/app/confirm-button";
import { LocalTime } from "@/components/app/local-time";
import { PageHeader, Panel } from "@/components/app/page";
import { InviteForm, RoleSelect } from "@/components/app/team-forms";
import { getDb } from "@/db";
import { roleLabels } from "@/lib/permissions";
import { removeInvite, removeMember } from "@/server/actions/workspace";
import { INVITE_DAYS, listInvites, listMembers } from "@/server/services/team";
import { requirePageAccess } from "@/server/session";

export const metadata: Metadata = { title: "Team" };

const roleRules = [
  ["Admin", "Everything, including team and settings."],
  ["Manager", "Products, suppliers, purchase orders, receiving and reports."],
  ["Staff", "See stock, receive deliveries and adjust stock."],
];

export default async function TeamPage() {
  const { ctx } = await requirePageAccess("team.manage");
  const db = await getDb();
  const members = await listMembers(db, ctx);
  const invites = await listInvites(db, ctx);

  return (
    <>
      <PageHeader title="Team" description="Who can use StockDesk in your company, and what they can do." />
      <div className="flex flex-col gap-4">
        <Panel title={`${members.length} ${members.length === 1 ? "person" : "people"}`}>
          <ul className="divide-y">
            {members.map((member) => (
              <li key={member.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3 sm:px-5">
                <div className="min-w-0">
                  <p className="font-medium break-words">
                    {member.name}
                    {member.userId === ctx.userId && <span className="font-normal text-muted-foreground"> (you)</span>}
                  </p>
                  <p className="text-sm break-all text-muted-foreground">{member.email}</p>
                </div>
                {member.userId === ctx.userId || ctx.isDemo ? (
                  <p>{roleLabels[member.role]}</p>
                ) : (
                  <div className="flex items-center gap-1">
                    <RoleSelect key={member.role} memberId={member.id} name={member.name} role={member.role} />
                    <ConfirmButton
                      icon
                      action={removeMember.bind(null, member.id)}
                      title={`Remove ${member.name}?`}
                      description="They can't open your company any more. Their name stays in the history."
                      confirmLabel="Remove"
                      success={`${member.name} was removed`}
                    >
                      <UserMinus aria-hidden="true" />
                      <span className="sr-only">Remove {member.name}</span>
                    </ConfirmButton>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Invite someone">
          {ctx.isDemo ? (
            <p className="p-4 text-muted-foreground sm:p-5">
              Inviting people and changing roles is switched off in the demo. Create your own company to try it.
            </p>
          ) : (
            <InviteForm days={INVITE_DAYS} />
          )}
          {invites.length > 0 && (
            <div className="border-t">
              <h3 className="px-4 pt-4 pb-1 font-semibold sm:px-5">Open links</h3>
              <ul className="divide-y">
                {invites.map((invite) => (
                  <li key={invite.id} className="flex items-center justify-between gap-4 px-4 py-2.5 sm:px-5">
                    <div className="min-w-0">
                      <p className="break-words">
                        <span className="font-medium">{invite.label}</span>, {roleLabels[invite.role].toLowerCase()}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        Made by {invite.createdByName}, works until <LocalTime value={invite.expiresAt} />
                      </p>
                    </div>
                    <ConfirmButton
                      icon
                      action={removeInvite.bind(null, invite.id)}
                      title={`Remove the link for ${invite.label}?`}
                      description="Nobody can join with this link any more."
                      confirmLabel="Remove link"
                      success="Link removed"
                    >
                      <X aria-hidden="true" />
                      <span className="sr-only">Remove the link for {invite.label}</span>
                    </ConfirmButton>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Panel>

        <Panel title="What each role can do">
          <dl className="grid gap-x-6 gap-y-3 p-4 sm:grid-cols-[6rem_1fr] sm:p-5">
            {roleRules.map(([role, rule]) => (
              <div key={role} className="sm:contents">
                <dt className="font-medium">{role}</dt>
                <dd className="text-muted-foreground">{rule}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      </div>
    </>
  );
}
