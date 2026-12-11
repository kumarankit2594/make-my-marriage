import { cookies } from "next/headers";
import { loginInput, sessionCookie, signIn } from "@/modules/auth/service";
import { listWeddings } from "@/modules/weddings/service";
import { dataResponse, readJson, RequestError, respond } from "@/server/http";
import { trustedClientIp } from "@/server/request-source";
import { Types } from "mongoose";

export async function POST(request: Request) {
  return respond(async () => {
    const input = await readJson(request, loginInput);
    const jar = await cookies();
    const result = await signIn(input, {
      previousToken: jar.get(sessionCookie)?.value,
      sourceIp: trustedClientIp(request.headers),
    });
    if (result.status === "throttled") {
      throw new RequestError(429, "RATE_LIMITED", "Too many attempts. Try again later.", result.retryAfter);
    }
    if (result.status === "invalid") {
      throw new RequestError(401, "INVALID_CREDENTIALS", "Email or password is incorrect.");
    }
    if (result.status === "passwordTooShort") {
      throw new RequestError(422, "VALIDATION_ERROR", "Use at least 12 characters for a new account password.");
    }

    const weddings = await listWeddings(new Types.ObjectId(result.user.id));
    jar.set(sessionCookie, result.token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      expires: result.expiresAt,
    });
    return dataResponse({
      user: result.user,
      memberships: weddings.map(({ id, role, side }) => ({ weddingId: id, role, side })),
    });
  });
}
