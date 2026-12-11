import "server-only";
import { randomUUID } from "node:crypto";
import type { z } from "zod";
import { cookies } from "next/headers";
import { readSession, sessionCookie, validCsrfToken } from "@/modules/auth/service";

export class RequestError extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly retryAfter?: number) {
    super(message);
  }
}

export const privateHeaders = { "Cache-Control": "private, no-store" };

export async function respond(handle: () => Promise<Response>) {
  try {
    return await handle();
  } catch (error) {
    const requestId = randomUUID();
    const headers = { ...privateHeaders, "X-Request-Id": requestId };
    if (error instanceof RequestError) {
      return Response.json({ error: { code: error.code, message: error.message, requestId } }, {
        status: error.status,
        headers: {
          ...headers,
          ...(error.retryAfter && { "Retry-After": String(error.retryAfter) }),
        },
      });
    }
    console.error("An application request failed.", { requestId });
    return Response.json({ error: {
      code: "DEPENDENCY_UNAVAILABLE",
      message: "The service is temporarily unavailable.",
      requestId,
    } }, {
      status: 503,
      headers,
    });
  }
}

function assertSameOrigin(request: Request) {
  const base = process.env.APP_BASE_URL ??
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined);
  const origin = base && URL.parse(base)?.origin;
  if (!origin || origin === "null") throw new Error("Application origin is unavailable.");
  if (request.headers.get("origin") !== origin || request.headers.get("host") !== new URL(origin).host) {
    throw new RequestError(403, "CSRF_REJECTED", "Request origin was rejected.");
  }
}

export async function readJson<T>(request: Request, schema: z.ZodType<T>) {
  assertSameOrigin(request);
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    throw new RequestError(415, "UNSUPPORTED_MEDIA_TYPE", "Send a JSON request.");
  }
  const reader = request.body?.getReader();
  if (!reader) throw new RequestError(400, "BAD_REQUEST", "Send a valid request.");
  const decoder = new TextDecoder();
  let body = "";
  let length = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > 8_192) {
      await reader.cancel();
      throw new RequestError(413, "PAYLOAD_TOO_LARGE", "Request is too large.");
    }
    body += decoder.decode(value, { stream: true });
  }
  body += decoder.decode();

  let input: unknown;
  try {
    input = JSON.parse(body);
  } catch {
    throw new RequestError(400, "BAD_REQUEST", "Send a valid JSON request.");
  }
  const result = schema.safeParse(input);
  if (!result.success) throw new RequestError(422, "VALIDATION_ERROR", "Check the required fields and try again.");
  return result.data;
}

export async function currentSession() {
  const token = (await cookies()).get(sessionCookie)?.value;
  const user = await readSession(token);
  return token && user ? { token, user } : null;
}

export async function requireSession(request?: Request) {
  const session = await currentSession();
  if (!session) throw new RequestError(401, "AUTH_REQUIRED", "Sign in to continue.");
  if (request && !validCsrfToken(session.token, request.headers.get("x-csrf-token"))) {
    throw new RequestError(403, "CSRF_REJECTED", "Reload the page and try again.");
  }
  return session;
}

export function dataResponse(data: unknown, status = 200) {
  const requestId = randomUUID();
  return Response.json({ data, meta: { requestId } }, {
    status,
    headers: { ...privateHeaders, "X-Request-Id": requestId },
  });
}
