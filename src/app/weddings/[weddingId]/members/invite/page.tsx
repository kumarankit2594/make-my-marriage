import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { csrfToken } from "@/modules/auth/service";
import { getWeddingTeam } from "@/modules/weddings/invitations";
import { currentSession } from "@/server/http";
import { WeddingShell } from "../../../wedding-shell";
import { InviteForm } from "./invite-form";

export default async function InviteMemberPage({ params }: PageProps<"/weddings/[weddingId]/members/invite">) {
  const session = await currentSession();
  if (!session) redirect("/sign-in");
  const { weddingId } = await params;
  const team = await getWeddingTeam(session.user._id, weddingId);
  if (!team) notFound();
  const { wedding, members, invitations } = team;
  const membersPath = `/weddings/${wedding.id}/members`;
  if (wedding.status === "archived") redirect(membersPath);
  const adminFilled = wedding.side === "both" ||
    members.filter(member => member.status === "active" && member.role === "admin").length >= 2;
  const adminPending = invitations.some(invite => invite.role === "admin" && invite.status === "pending");
  const csrf = csrfToken(session.token);

  return (
    <WeddingShell displayName={session.user.displayName} csrf={csrf}>
      <main className="page-width w-full max-w-[42rem] flex-1 py-7 sm:py-10">
        <Link href={membersPath} className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-muted hover:underline">
          <span aria-hidden="true">←</span> Back to Members &amp; Invitations
        </Link>
        <p className="mt-4 w-fit max-w-full rounded-full bg-sage px-3 py-1 text-xs font-semibold break-words text-teal">{wedding.title}</p>
        <h1 className="section-heading mt-2">Invite a family member</h1>
        <p className="mt-2 mb-6 text-sm text-muted">Invite someone you trust to help plan your wedding.</p>
        <InviteForm
          weddingId={wedding.id}
          csrf={csrf}
          counterpart={wedding.side === "bride" ? "groom" : "bride"}
          adminUnavailable={adminFilled ? "Both administrator positions are filled." : adminPending ? "An administrator invitation is pending." : null}
        />
      </main>
    </WeddingShell>
  );
}
