import { session } from "@/server/access";
import { photoRequest } from "@/server/photo-data";
import { objects, variants, type Variant } from "@/server/photo-storage.mjs";
import { isUuid } from "@/photography";

export const dynamic = "force-dynamic";
const headers = {
  "Cache-Control": "private, no-store",
  Vary: "Cookie",
  "X-Content-Type-Options": "nosniff",
};
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string; variant: string }> },
) {
  const { id, variant } = await params;
  if (!isUuid(id) || !Object.hasOwn(variants, variant))
    return new Response(null, { status: 404, headers });
  try {
    const token = (await session())?.token;
    const permit = () => photoRequest("photo_media", { image: id }, token);
    const result = await permit();
    const key = result.ok ? await result.json() : null;
    if (!isUuid(key)) return new Response(null, { status: 404, headers });
    const data = await objects.read(key, variant as Variant);
    const stillAllowed = await permit();
    if (!stillAllowed.ok || (await stillAllowed.json()) !== key)
      return new Response(null, { status: 404, headers });
    return new Response(new Uint8Array(data), {
      headers: { ...headers, "Content-Type": "image/webp" },
    });
  } catch {
    return new Response(null, { status: 404, headers });
  }
}
