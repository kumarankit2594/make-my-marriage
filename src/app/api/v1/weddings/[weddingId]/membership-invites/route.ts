import { invitationEmailSender } from "@/modules/weddings/invitation-email";
import { getWeddingTeam, invitationInput, issueInvitation } from "@/modules/weddings/invitations";
import { dataResponse, readJson, RequestError, requireSession } from "@/server/http";
import { limitInvitationRequests, respondToInvitation } from "@/server/invitation-response";

type Context = RouteContext<"/api/v1/weddings/[weddingId]/membership-invites">;

export function GET(_request: Request, { params }: Context) {
  return respondToInvitation(async () => {
    const { user } = await requireSession();
    const { weddingId } = await params;
    const team = await getWeddingTeam(user._id, weddingId);
    if (!team) throw new RequestError(404, "NOT_FOUND", "Wedding was not found.");
    return dataResponse(team.invitations);
  });
}

export function POST(request: Request, { params }: Context) {
  return respondToInvitation(async () => {
    const { user } = await requireSession(request);
    const input = await readJson(request, invitationInput);
    await limitInvitationRequests(request, String(user._id));
    const { weddingId } = await params;
    const deliver = invitationEmailSender();
    if (!deliver) {
      const team = await getWeddingTeam(user._id, weddingId);
      if (!team) throw new RequestError(404, "NOT_FOUND", "Wedding was not found.");
      throw new RequestError(503, "DEPENDENCY_UNAVAILABLE", "Invitation email has not been configured yet.");
    }
    return dataResponse(await issueInvitation(user._id, weddingId, input, deliver), 201);
  });
}
