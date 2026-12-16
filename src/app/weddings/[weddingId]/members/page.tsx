import { RemoveMember } from "./remove-member";
import { InvitationList } from "./invitation-list";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { csrfToken } from "@/modules/auth/service";
import { getWeddingTeam } from "@/modules/weddings/invitations";
import { currentSession } from "@/server/http";
import { MemberAvatar, WeddingShell } from "../../wedding-shell";
import { WorkspaceNotice } from "../../workspace-notice";

const familySides = { bride: "Bride’s family", groom: "Groom’s family", both: "Both families" };
const roles = { admin: "Administrator", organizer: "Family Organizer" };
export default async function MembersPage({ params, searchParams }: PageProps<"/weddings/[weddingId]/members">) {
  const session = await currentSession();
  if (!session) redirect("/sign-in");
  const { weddingId } = await params;
  const team = await getWeddingTeam(session.user._id, weddingId);
  if (!team) notFound();

  const { wedding, members, invitations } = team;
  const { invited, membership } = await searchParams;
  const notice = membership === "removed" ? "Member removed." : membership === "requested"
    ? "Removal requested. The other administrator must approve within seven days."
    : membership === "rejected" ? "Removal request declined." : null;
  const invitePath = `/weddings/${wedding.id}/members/invite`;
  const canInvite = wedding.status !== "archived";
  const active = members.filter(member => member.status === "active").length;
  const date = new Intl.DateTimeFormat("en-IN", {
    day: "numeric", month: "short", year: "numeric", timeZone: wedding.timeZone,
  });

  return (
    <WeddingShell displayName={session.user.displayName} csrf={csrfToken(session.token)}>
      <main className="page-width w-full max-w-6xl flex-1 pt-5 pb-16">
        <Link href={`/weddings/${wedding.id}`} className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-muted hover:text-teal hover:underline">
          <span aria-hidden="true">←</span> Back to Wedding Workspace
        </Link>
        <p className="mt-5 text-sm font-semibold break-words text-teal">{wedding.title}</p>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <h1 className="section-heading">Members &amp; Invitations</h1>
          {canInvite && <Link href={invitePath} className="primary-action min-h-11 px-5">+ Invite Member</Link>}
        </div>
        <p className="mt-2 text-muted">Manage the family members helping you plan your wedding.</p>
        {invited === "1" && <div className="mt-5"><WorkspaceNotice flag="invited" message="Invitation sent." /></div>}

        {notice && <div className="mt-5"><WorkspaceNotice flag="membership" message={notice} /></div>}
        <section aria-labelledby="members" className="mt-8 overflow-hidden rounded-xl border border-line bg-white">
          <div className="p-5 sm:p-6">
            <h2 id="members" className="font-display text-2xl">Members</h2>
            <p className="mt-1 text-sm text-muted">{active} active {active === 1 ? "member" : "members"} in this wedding workspace</p>
          </div>
          <table aria-labelledby="members" className="block w-full text-left text-sm lg:table lg:table-fixed">
            <thead className="hidden border-y border-line bg-slate-50 text-xs tracking-wide text-muted uppercase lg:table-header-group">
              <tr className="[&>th]:px-5 [&>th]:py-3">
                <th scope="col" className="w-[32%]">Member</th>
                <th scope="col">Role</th>
                <th scope="col">Family side</th>
                <th scope="col">Joined</th>
                <th scope="col">Status</th>
                {canInvite && <th scope="col">Actions</th>}
              </tr>
            </thead>
            <tbody className="block divide-y divide-line border-t border-line lg:table-row-group lg:border-0">
              {members.map(member => (
                <tr key={member.id} className="grid gap-3 p-5 sm:grid-cols-2 lg:table-row lg:[&>td]:p-5">
                  <td className="min-w-0 sm:col-span-2">
                    <div className="flex items-center gap-3">
                      <MemberAvatar displayName={member.displayName} />
                      <div className="min-w-0 [overflow-wrap:anywhere]">
                        <span className="font-semibold">{member.displayName}</span>
                        {member.isCurrentUser && <span className="ml-2 rounded bg-panel px-2 py-0.5 text-xs font-semibold text-teal">You</span>}
                        <p className="mt-1 text-xs text-muted">{member.email}</p>
                      </div>
                    </div>
                  </td>
                  <td><span className="rounded-full bg-sage px-3 py-1 text-xs font-semibold text-teal">{roles[member.role]}</span></td>
                  <td>{familySides[member.side]}</td>
                  <td className="text-muted"><span className="lg:hidden">Joined </span>{date.format(member.joinedAt)}</td>
                  <td>
                    <span className={member.status === "active" ? "text-green-800" : "text-amber-800"}>
                      <span aria-hidden="true">● </span>{member.status === "active" ? "Active" : "Suspended"}
                    </span>
                  </td>
                  {canInvite && <td>
                    {member.role === "admin" && member.status !== "active" ? "—" :
                      <RemoveMember weddingId={wedding.id} csrf={csrfToken(session.token)}
                        memberId={member.id} name={member.displayName} email={member.email}
                        admin={member.role === "admin"} self={member.isCurrentUser} removalId={member.removalId} />}
                  </td>}
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section aria-labelledby="invitations" className="mt-6 rounded-xl border border-line bg-white">
          <h2 id="invitations" className="border-b border-line p-5 font-display text-2xl sm:p-6">Invitations</h2>
          {invitations.length === 0 ? (
            <div className="px-5 py-12 text-center">
              <span aria-hidden="true" className="mx-auto grid size-12 place-items-center rounded-full bg-panel text-2xl text-teal">✉</span>
              <h3 className="mt-4 font-display text-xl">No invitations sent yet</h3>
              <p className="mt-2 text-sm text-muted">Invitations to join this wedding will appear here.</p>
              {canInvite && (
                <Link href={invitePath} className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-sage px-5 text-sm font-semibold text-teal hover:bg-panel">
                  + Invite Member
                </Link>
              )}
            </div>
          ) : (
            <InvitationList
              weddingId={wedding.id}
              csrf={csrfToken(session.token)}
              canManage={canInvite}
              invitations={invitations.map(invite => ({
                id: invite.id,
                email: invite.email,
                role: roles[invite.role],
                side: familySides[invite.side],
                status: invite.status,
                invited: date.format(invite.invitedAt),
                expires: date.format(invite.expiresAt),
              }))}
            />
          )}
        </section>
      </main>
    </WeddingShell>
  );
}
