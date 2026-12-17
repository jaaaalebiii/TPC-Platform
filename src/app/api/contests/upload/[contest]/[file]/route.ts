import { requireActionOrigin } from "@/server/action-origin";
import { session } from "@/server/access";
import { contestRequest } from "@/server/contest-data";
import { processContestPhoto } from "@/server/photo-processing";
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
  { params }: { params: Promise<{ contest: string; file: string }> },
) {
  try {
    await requireActionOrigin();
  } catch {
    return reply(403, "Untrusted request origin.");
  }
  const viewer = await session();
  if (!viewer) return reply(401, "Sign in to submit a photograph.");
  const { contest, file } = await params;
  if (!isUuid(contest) || !isUuid(file)) return reply(400, "Invalid upload.");
  const release = processingSlot();
  if (!release) return reply(429, "Image processor is busy. Retry shortly.");
  try {
    const result = await contestRequest(
      "contest_claim",
      { event_id: contest, file_id: file },
      viewer.token,
    );
    if (!result.ok) {
      const error = await result.json().catch(() => ({}));
      if (error.code === "54000")
        return reply(
          429,
          "Upload processing limit reached. Try again in a minute.",
        );
      if (error.code === "23514" || result.status === 409)
        return reply(
          409,
          "The deadline passed or the image is still processing.",
        );
      if (result.status === 403 || result.status === 401)
        return reply(403, "You do not have permission for this submission.");
      return reply(503, "Could not claim the upload. Retry shortly.");
    }
    const claim = await result.json();
    if (claim.ready) return reply(200, "Submission received.");
    const output = await processContestPhoto(
      req,
      file,
      claim.key,
      claim.size,
      claim.hash,
    );
    return reply(output.status, output.message);
  } catch {
    return reply(503, "Image processor is unavailable. Retry shortly.");
  } finally {
    release();
  }
}
