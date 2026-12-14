import { deleteWedding, getWedding, weddingDeletionInput } from "@/modules/weddings/service";
import { dataResponse, privateHeaders, readJson, RequestError, requireSession, respond } from "@/server/http";

export async function GET(_request: Request, { params }: RouteContext<"/api/v1/weddings/[weddingId]">) {
  return respond(async () => {
    const { user } = await requireSession();
    const { weddingId } = await params;
    const wedding = await getWedding(user._id, weddingId);
    if (!wedding) throw new RequestError(404, "NOT_FOUND", "Wedding was not found.");
    return dataResponse(wedding);
  });
}

export async function DELETE(request: Request, { params }: RouteContext<"/api/v1/weddings/[weddingId]">) {
  return respond(async () => {
    const { user } = await requireSession(request);
    await readJson(request, weddingDeletionInput);
    const { weddingId } = await params;
    if (!await deleteWedding(user._id, weddingId)) {
      throw new RequestError(404, "NOT_FOUND", "Wedding was not found or you cannot delete it.");
    }
    return new Response(null, { status: 204, headers: privateHeaders });
  });
}
