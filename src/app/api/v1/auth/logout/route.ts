import { cookies } from "next/headers";
import { z } from "zod";
import { revokeSession, sessionCookie } from "@/modules/auth/service";
import { dataResponse, readJson, requireSession, respond } from "@/server/http";

const logoutInput = z.strictObject({});

export async function POST(request: Request) {
  return respond(async () => {
    await readJson(request, logoutInput);
    const session = await requireSession(request);
    await revokeSession(session.token);
    (await cookies()).delete(sessionCookie);
    return dataResponse({ signedOut: true });
  });
}
