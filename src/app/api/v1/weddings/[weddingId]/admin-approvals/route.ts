import { manageRemoval, removalRequest } from "@/modules/weddings/member-removal";
import { dataResponse, readJson, requireSession } from "@/server/http";
import { respondToInvitation } from "@/server/invitation-response";

export function POST(request: Request, { params }: RouteContext<"/api/v1/weddings/[weddingId]/admin-approvals">) {
  return respondToInvitation(async () => {
    const { user } = await requireSession(request);
    const input = await readJson(request, removalRequest);
    const paramsValue = await params;
    const result = await manageRemoval(user._id, paramsValue.weddingId, {
      kind: "request", memberId: input.targetMembershipId,
    });
    return dataResponse(result, 201);
  });
}
