import { deleteWedding, getWedding, updateWedding, weddingDeletionInput, weddingIfMatch, weddingUpdateInput } from "@/modules/weddings/service";
import { dataResponse, privateHeaders, readJson, RequestError, requireSession, respond } from "@/server/http";

export async function GET(_request: Request, { params }: RouteContext<"/api/v1/weddings/[weddingId]">) {
  return respond(async () => {
    const { user } = await requireSession();
    const { weddingId } = await params;
    const wedding = await getWedding(user._id, weddingId);
    if (!wedding) throw new RequestError(404, "NOT_FOUND", "Wedding was not found.");
    const response = dataResponse(wedding);
    response.headers.set("ETag", `"v${wedding.version}"`);
    return response;
  });
}

export async function PATCH(request: Request, { params }: RouteContext<"/api/v1/weddings/[weddingId]">) {
  return respond(async () => {
    const { user } = await requireSession(request);
    const input = await readJson(request, weddingUpdateInput);
    const ifMatch = request.headers.get("If-Match");
    if (!ifMatch) throw new RequestError(428, "PRECONDITION_REQUIRED", "Reload the wedding details before saving.");
    const version = weddingIfMatch.safeParse(ifMatch);
    if (!version.success) throw new RequestError(412, "VERSION_MISMATCH", "Reload the wedding details before saving.");

    const { weddingId } = await params;
    const result = await updateWedding(user._id, weddingId, version.data, input);
    if (result.status === "notFound") throw new RequestError(404, "NOT_FOUND", "Wedding was not found or you cannot edit it.");
    if (result.status === "archived") throw new RequestError(409, "STATE_CONFLICT", "Archived weddings are read-only.");
    if (result.status !== "saved") {
      throw new RequestError(412, "VERSION_MISMATCH", "These details changed after you opened the form. Reload the latest details and try again.");
    }

    const response = dataResponse({ id: weddingId, version: result.version });
    response.headers.set("ETag", `"v${result.version}"`);
    return response;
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
