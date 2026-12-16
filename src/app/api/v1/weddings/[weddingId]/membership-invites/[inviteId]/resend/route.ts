import { z } from "zod";
import { invitationEmailSender } from "@/modules/weddings/invitation-email";
import { issueInvitation } from "@/modules/weddings/invitations";
import { dataResponse, readJson, RequestError, requireSession } from "@/server/http";
import { limitInvitationRequests, respondToInvitation } from "@/server/invitation-response";

export function POST(
  request: Request,
  { params }: RouteContext<"/api/v1/weddings/[weddingId]/membership-invites/[inviteId]/resend">,
) {
  return respondToInvitation(async () => {
    const { user } = await requireSession(request);
    await readJson(request, z.strictObject({}));
    await limitInvitationRequests(request, String(user._id));
    const { weddingId, inviteId } = await params;
    const deliver = invitationEmailSender();
    if (!deliver) throw new RequestError(503, "DEPENDENCY_UNAVAILABLE", "Invitation email has not been configured yet.");
    return dataResponse(await issueInvitation(user._id, weddingId, { resendId: inviteId }, deliver), 201);
  });
}
