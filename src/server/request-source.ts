import "server-only";
import { isIP } from "node:net";

export function trustedClientIp(headers: Headers) {
  if (process.env.VERCEL !== "1") return undefined;

  const address = headers.get("x-vercel-forwarded-for")?.trim();
  const version = address ? isIP(address) : 0;
  if (!address || !version) throw new Error("Vercel client address is unavailable.");

  return version === 6 ? new URL(`http://[${address}]`).hostname.slice(1, -1) : address;
}
