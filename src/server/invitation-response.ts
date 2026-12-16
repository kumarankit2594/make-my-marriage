import "server-only";

import { invitationRetryAfter } from "@/modules/auth/service";
import { trustedClientIp } from "./request-source";
import { InvitationError } from "@/modules/weddings/invitations";
import { RequestError, respond } from "./http";

export function respondToInvitation(handle: () => Promise<Response>, accepting = false) {
  return respond(async () => {
    try {
      return await handle();
    } catch (error) {
      if (!(error instanceof InvitationError)) throw error;
      if (error.reason === "throttled") throw new RequestError(429, "RATE_LIMITED", error.message, error.retryAfter);
      if (error.reason === "notFound") throw new RequestError(404, "NOT_FOUND", error.message);
      if (error.reason === "conflict") throw new RequestError(409, "STATE_CONFLICT", error.message);
      if (accepting) throw new RequestError(410, "INVITATION_CLOSED", error.message);
      throw new RequestError(503, "DEPENDENCY_UNAVAILABLE", error.message);
    }
  });
}

export async function limitInvitationRequests(request: Request, senderId?: string) {
  const identity = senderId ?? trustedClientIp(request.headers);
  if (!identity) return;
  const seconds = await invitationRetryAfter(senderId ? "send" : "access", identity);
  if (seconds) throw new RequestError(429, "RATE_LIMITED", "Too many invitation requests. Try again later.", seconds);
}
