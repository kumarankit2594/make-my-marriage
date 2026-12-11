import { connectDatabase } from "@/server/database/connection";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    const { db } = await connectDatabase();
    if (!db) throw new Error("Database connection unavailable.");
    await db.command({ ping: 1 }, { timeoutMS: 5_000 });
    return Response.json({ status: "ok" }, { headers });
  } catch {
    return Response.json({ status: "unavailable" }, { status: 503, headers });
  }
}
