import { getWeddingTeam } from "@/modules/weddings/invitations";
import { dataResponse, RequestError, requireSession, respond } from "@/server/http";

export function GET(_request: Request, { params }: RouteContext<"/api/v1/weddings/[weddingId]/members">) {
  return respond(async () => {
    const { user } = await requireSession();
    const { weddingId } = await params;
    const team = await getWeddingTeam(user._id, weddingId);
    if (!team) throw new RequestError(404, "NOT_FOUND", "Wedding was not found.");
    return dataResponse(team.members);
  });
}
