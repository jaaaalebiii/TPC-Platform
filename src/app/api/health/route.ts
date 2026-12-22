import { request } from "@/server/access";
import { queryWorker } from "@/server/photo-storage.mjs";

export const dynamic = "force-dynamic";
export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    const [auth, data] = await Promise.all([
      request("auth", "health"),
request("data", "profiles?select=username&limit=0"),
queryWorker("select 1"),
    ]);
    if (!auth.ok || !data.ok) throw Error("Service unavailable");
    return Response.json({ ready: true }, { headers });
  } catch {
    return Response.json({ ready: false }, { status: 503, headers });
  }
}
