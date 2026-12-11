import { getWedding } from "@/modules/weddings/service";
import { dataResponse, RequestError, requireSession, respond } from "@/server/http";

export async function GET(_request: Request, { params }: RouteContext<"/api/v1/weddings/[weddingId]">) {
  return respond(async () => {
    const { user } = await requireSession();
    const { weddingId } = await params;
    const wedding = await getWedding(user._id, weddingId);
    if (!wedding) throw new RequestError(404, "NOT_FOUND", "Wedding was not found.");
    return dataResponse(wedding);
  });
}
