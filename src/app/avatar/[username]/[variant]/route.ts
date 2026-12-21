import { request, session } from "@/server/access";
import { objects } from "@/server/photo-storage.mjs";
import { isUuid } from "@/photography";

export const dynamic = "force-dynamic";
const headers = {
  "Cache-Control": "private, no-store",
  Vary: "Cookie",
  "X-Content-Type-Options": "nosniff",
};
const missing = () => new Response(null, { status: 404, headers });
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ username: string; variant: string }> },
) {
  const { username, variant } = await params;
  if (!/^[a-z][a-z0-9_]{2,29}$/.test(username) || !["small", "medium"].includes(variant))
    return missing();
  try {
    const token = (await session())?.token;
    const permit = () => request("data", "rpc/avatar_media", token, { username });
    const initial = await permit();
    const key = initial.ok ? await initial.json() : null;
    if (!isUuid(key)) return missing();
    const bytes = await objects.read(key, variant as "small" | "medium");
    const current = await permit();
    if (!current.ok || await current.json() !== key) return missing();
    return new Response(new Uint8Array(bytes), {
      headers: { ...headers, "Content-Type": "image/webp" },
    });
  } catch { return missing(); }
}
