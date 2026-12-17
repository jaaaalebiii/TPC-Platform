import { requireActionOrigin } from "@/server/action-origin";
import { ownProfile, session } from "@/server/access";
import { photoRequest } from "@/server/photo-data";
import { processPhoto } from "@/server/photo-processing";
import { processingSlot } from "@/server/image-slots";
import { isUuid } from "@/photography";

export const dynamic = "force-dynamic";
const reply = (status: number, message: string) =>
  Response.json(
    { message },
    { status, headers: { "Cache-Control": "private, no-store" } },
  );
export async function PUT(
  req: Request,
  { params }: { params: Promise<{ post: string; image: string }> },
) {
  try {
    await requireActionOrigin();
  } catch {
    return reply(403, "Untrusted request origin.");
  }
  const account = await session();
  if (!account || !(await ownProfile()))
    return reply(401, "Sign in and complete your profile.");
  const { post, image } = await params;
  if (!isUuid(post) || !isUuid(image)) return reply(400, "Invalid upload.");
  const release = processingSlot();
  if (!release) return reply(429, "Image processor is busy. Retry shortly.");
  try {
    const claim = await photoRequest(
      "photo_claim",
      { post, image },
      account.token,
    );
    if (!claim.ok) {
      const error = await claim.json().catch(() => null);
      if (error?.code === "54000")
        return reply(
          429,
          "Upload processing limit reached. Try again in a minute.",
        );
      if (claim.status === 409)
        return reply(409, "This image is processing. Retry shortly.");
      return reply(
        claim.status === 403 ? 403 : 503,
        "Could not authorize this upload.",
      );
    }
    const entry = await claim.json();
    if (entry.ready) return reply(200, "Image ready.");
    const result = await processPhoto(
      req,
      image,
      entry.key,
      entry.bytes,
      entry.hash,
    );
    return reply(result.status, result.message);
  } catch {
    return reply(503, "Image processor is unavailable. Retry shortly.");
  } finally {
    release();
  }
}
