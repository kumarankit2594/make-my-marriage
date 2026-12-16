import { cookies } from "next/headers";
import { sessionCookie } from "@/modules/auth/service";
import { acceptInvitation, acceptInvitationInput, joinWithCredentials } from "@/modules/weddings/invitations";
import { currentSession, dataResponse, readJson, RequestError, requireSession } from "@/server/http";
import { limitInvitationRequests, respondToInvitation } from "@/server/invitation-response";
import { trustedClientIp } from "@/server/request-source";

export function POST(request: Request) {
  return respondToInvitation(async () => {
    const input = await readJson(request, acceptInvitationInput);
    await limitInvitationRequests(request);
    if (!("email" in input)) {
      const session = await requireSession(request);
      return dataResponse({ weddingId: await acceptInvitation(session.user._id, input.token) });
    }
    if (await currentSession()) {
      throw new RequestError(409, "SESSION_CHANGED", "Your account changed. Reload the invitation.");
    }
    const result = await joinWithCredentials(input, trustedClientIp(request.headers));
    if (result.status === "throttled") {
      throw new RequestError(429, "RATE_LIMITED", "Too many attempts. Try again later.", result.retryAfter);
    }
    if (result.status === "passwordTooShort") {
      throw new RequestError(422, "VALIDATION_ERROR", "Use at least 12 characters for a new account password.");
    }
    if (result.status === "invalid") {
      throw new RequestError(401, "INVALID_CREDENTIALS", "Email or password is incorrect.");
    }

    const jar = await cookies();
    jar.set(sessionCookie, result.token, {
      httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production",
      path: "/", expires: result.expiresAt,
    });
    return dataResponse({ weddingId: result.weddingId });
  }, true);
}
