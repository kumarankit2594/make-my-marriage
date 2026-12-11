import { createWedding, listWeddings, weddingInput, weddingRequestId, WeddingSetupConflict } from "@/modules/weddings/service";
import { dataResponse, readJson, RequestError, requireSession, respond } from "@/server/http";

export async function GET() {
  return respond(async () => {
    const { user } = await requireSession();
    return dataResponse(await listWeddings(user._id));
  });
}

export async function POST(request: Request) {
  return respond(async () => {
    const input = await readJson(request, weddingInput);
    const { user } = await requireSession(request);
    const requestId = weddingRequestId.safeParse(request.headers.get("Idempotency-Key"));
    if (!requestId.success) throw new RequestError(400, "BAD_REQUEST", "Provide a valid Idempotency-Key.");
    try {
      const id = await createWedding(user, input, requestId.data);
      if (!id) throw new RequestError(403, "FORBIDDEN", "Your account cannot create a wedding.");
      return dataResponse({ id }, 201);
    } catch (error) {
      if (error instanceof WeddingSetupConflict) {
        throw new RequestError(409, "IDEMPOTENCY_CONFLICT", "This request key was already used with different wedding details.");
      }
      throw error;
    }
  });
}
