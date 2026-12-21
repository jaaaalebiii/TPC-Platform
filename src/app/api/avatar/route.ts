import { requireActionOrigin } from "@/server/action-origin";
import { ownProfile, request, session } from "@/server/access";
import { processAvatarPhoto } from "@/server/photo-processing";
import { processingSlot } from "@/server/image-slots";
import { avatarLimit } from "@/avatar";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };
const reply = (status: number, message: string) => Response.json({ message }, { status, headers });

export async function PUT(req: Request) {
  try { await requireActionOrigin(); } catch { return reply(403, "Untrusted request origin."); }
  const viewer = await session();
  if (!viewer || !(await ownProfile())) return reply(401, "Sign in and complete your profile.");
  const size = Number(req.headers.get("x-image-size"));
  const hash = req.headers.get("x-image-sha256") ?? "";
  const x = Number(req.headers.get("x-crop-x"));
  const y = Number(req.headers.get("x-crop-y"));
  const zoom = Number(req.headers.get("x-crop-zoom"));
  if (!Number.isSafeInteger(size) || size < 1 || size > avatarLimit ||
      !/^[a-f0-9]{64}$/.test(hash) ||
      !Number.isFinite(x) || x < 0 || x > 1 ||
      !Number.isFinite(y) || y < 0 || y > 1 ||
      !Number.isFinite(zoom) || zoom < 1 || zoom > 3)
    return reply(400, "Choose a valid picture and crop.");
  const release = processingSlot();
  if (!release) return reply(429, "Image processor is busy. Try again shortly.");
  try {
    const claim = await request("data", "rpc/avatar_claim", viewer.token, {
      source_bytes: size, source_hash: hash,
    });
    if (!claim.ok) {
      const error = await claim.json().catch(() => ({}));
      if (error.code === "54000") return reply(429, "Too many profile picture attempts. Try again later.");
      return reply(claim.status === 401 || claim.status === 403 ? 403 : 503,
        "Could not authorize this profile picture.");
    }
    const key = await claim.json();
    if (typeof key !== "string") return reply(503, "Could not begin the profile picture upload.");
    const result = await processAvatarPhoto(req, viewer.id, key, size, hash, x, y, zoom);
    return reply(result.status, result.message);
  } catch {
    return reply(503, "Profile picture service is unavailable. Try again.");
  } finally { release(); }
}

export async function DELETE() {
  try { await requireActionOrigin(); } catch { return reply(403, "Untrusted request origin."); }
  const viewer = await session();
  if (!viewer || !(await ownProfile())) return reply(401, "Sign in and complete your profile.");
  const removed = await request("data", "rpc/avatar_remove", viewer.token, {}).catch(() => null);
  if (!removed?.ok) return reply(removed?.status === 403 ? 403 : 503, "Could not remove the profile picture.");
  return reply(200, "Profile picture removed.");
}
