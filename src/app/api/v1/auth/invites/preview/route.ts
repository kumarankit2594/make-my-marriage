import { limitInvitationRequests } from "@/server/invitation-response";
import { csrfToken } from "@/modules/auth/service";
import { previewInput, previewInvitation } from "@/modules/weddings/invitations";
import { currentSession, dataResponse, readJson, respond } from "@/server/http";

export function POST(request: Request) {
  return respond(async () => {
    const { token } = await readJson(request, previewInput);
    await limitInvitationRequests(request);
    const session = await currentSession();
    const preview = await previewInvitation(token, session?.user._id);
    return dataResponse({ ...preview, csrf: session ? csrfToken(session.token) : undefined });
  });
}
