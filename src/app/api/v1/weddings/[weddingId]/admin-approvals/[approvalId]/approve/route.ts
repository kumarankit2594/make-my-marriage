import { z } from "zod";
import { manageRemoval } from "@/modules/weddings/member-removal";
import { privateHeaders, readJson, requireSession } from "@/server/http";
import { respondToInvitation } from "@/server/invitation-response";

export function POST(request: Request, { params }: RouteContext<"/api/v1/weddings/[weddingId]/admin-approvals/[approvalId]/approve">) {
  return respondToInvitation(async () => {
    const { user } = await requireSession(request);
    await readJson(request, z.strictObject({ confirm: z.literal(true) }));
    const paramsValue = await params;
    await manageRemoval(user._id, paramsValue.weddingId, {
      kind: "approve", approvalId: paramsValue.approvalId,
    });
    return new Response(null, { status: 204, headers: privateHeaders });
  });
}
