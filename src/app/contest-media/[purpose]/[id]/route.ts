import { session } from "@/server/access";
import { contestRequest } from "@/server/contest-data";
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
  { params }: { params: Promise<{ purpose: string; id: string }> },
) {
  const { purpose, id } = await params;
  if (!isUuid(id) || !["mine", "judge", "gallery", "tie"].includes(purpose))
    return missing();
  try {
    const token = purpose === "gallery" ? undefined : (await session())?.token;
    if (purpose !== "gallery" && !token) return missing();
    const permit = () =>
      contestRequest("contest_media", { entry_id: id, purpose }, token);
    const allowed = await permit();
    const key = allowed.ok ? await allowed.json() : null;
    if (!isUuid(key)) return missing();
    const bytes = await objects.read(key, "large");
    const current = await permit();
    if (!current.ok || (await current.json()) !== key) return missing();
    return new Response(new Uint8Array(bytes), {
      headers: { ...headers, "Content-Type": "image/webp" },
    });
  } catch {
    return missing();
  }
}
