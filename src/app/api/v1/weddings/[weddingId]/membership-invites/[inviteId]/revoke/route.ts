import { z } from "zod";
import { revokeInvitation } from "@/modules/weddings/invitations";
import { privateHeaders, readJson, requireSession } from "@/server/http";
import { respondToInvitation } from "@/server/invitation-response";

const empty = z.strictObject({});

export function POST(
  request: Request,
  { params }: RouteContext<"/api/v1/weddings/[weddingId]/membership-invites/[inviteId]/revoke">,
) {
  return respondToInvitation(async () => {
    const { user } = await requireSession(request);
    await readJson(request, empty);
    const { weddingId, inviteId } = await params;
    await revokeInvitation(user._id, weddingId, inviteId);
    return new Response(null, { status: 204, headers: privateHeaders });
  });
}
