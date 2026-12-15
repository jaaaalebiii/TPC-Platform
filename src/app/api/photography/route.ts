import { requireActionOrigin } from "@/server/action-origin";
import { ownProfile, session } from "@/server/access";
import { photoRequest, type PhotoRPC } from "@/server/photo-data";
import { checkedSizes, description, isPhotoHash, isUuid } from "@/photography";

export const dynamic = "force-dynamic";
const privateHeaders = { "Cache-Control": "private, no-store", Vary: "Cookie" };
function reply(status: number, message: string) {
  return Response.json({ message }, { status, headers: privateHeaders });
}
async function payload(req: Request) {
  if (!req.body) return;
  let length = 0;
  const chunks: Uint8Array[] = [];
  for await (const chunk of req.body as unknown as AsyncIterable<Uint8Array>) {
    length += chunk.length;
    if (length > 8192) throw Error("Request too large");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<
    string,
    unknown
  > | null;
}
export async function GET(req: Request) {
  const viewer = await session();
  if (!viewer || !(await ownProfile()))
    return reply(401, "Sign in and complete your profile.");
  const operation = new URL(req.url).searchParams.get("operation");
  if (operation !== null && !isUuid(operation))
    return reply(400, "Invalid request identifier.");
  const result = await photoRequest(
    "photo_uploads",
    operation ? { operation } : {},
    viewer.token,
  ).catch(() => null);
  if (!result?.ok) return reply(503, "Could not check uploads. Try again.");
  return Response.json(await result.json(), { headers: privateHeaders });
}
export async function POST(req: Request) {
  try {
    await requireActionOrigin();
  } catch {
    return reply(403, "Untrusted request origin.");
  }
  const viewer = await session();
  if (!viewer || !(await ownProfile()))
    return reply(401, "Sign in and complete your profile.");
  let body;
  try {
    body = await payload(req);
  } catch {
    return reply(400, "Invalid request.");
  }
  if (!body) return reply(400, "Invalid request.");
  const { id, operation, action } = body;
  const uploadOperation = action === "reserve" || action === "discard";
  if (uploadOperation ? !isUuid(operation) : !isUuid(id))
    return reply(400, "Invalid request identifier.");
  let rpc: PhotoRPC;
  let args: object = uploadOperation ? { operation } : { post: id };
  switch (action) {
    case "discard":
      rpc = "photo_discard";
      break;
    case "reserve":
    case "edit": {
      const fields = description(body.caption, body.category, body.visibility);
      if (!fields)
        return reply(
          400,
          "Enter a caption and choose a category and visibility.",
        );
      if (
        action === "reserve" &&
        (!checkedSizes(body.sizes) ||
          !Array.isArray(body.hashes) ||
          body.hashes.length !== body.sizes.length ||
          !body.hashes.every(isPhotoHash))
      )
        return reply(
          400,
          "Choose one to five verified images, each up to 20 MB.",
        );
      rpc = action === "reserve" ? "photo_reserve" : "photo_edit";
      args = {
        ...args,
        ...fields,
        ...(action === "reserve"
          ? { sizes: body.sizes, hashes: body.hashes }
          : {}),
      };
      break;
    }
    case "publish":
      rpc = "photo_publish";
      break;
    case "delete":
      rpc = "photo_delete";
      break;
    case "like":
    case "bookmark":
      if (typeof body.enabled !== "boolean")
        return reply(400, "Invalid action.");
      rpc = "photo_engage";
      args = { ...args, operation: action, enabled: body.enabled };
      break;
    case "comment":
      if (
        typeof body.text !== "string" ||
        !body.text.trim() ||
        body.text.trim().length > 600
      )
        return reply(400, "Enter a comment of up to 600 characters.");
      rpc = "photo_engage";
      args = { ...args, operation: action, message: body.text.trim() };
      break;
    default:
      return reply(400, "Unknown action.");
  }
  const result = await photoRequest(rpc, args, viewer.token).catch(() => null);
  if (!result) return reply(503, "Service unavailable. Try again.");
  if (!result.ok) {
    const error = await result.json().catch(() => ({}));
    if (error.code === "54000")
      return reply(
        429,
        action === "reserve"
          ? "Upload rate or storage allowance reached. Try later or remove a post."
          : action === "comment"
            ? "Please wait before commenting again."
            : "Too many requests. Try again shortly.",
      );
    if (result.status === 403 || result.status === 401)
      return reply(403, "You do not have permission for this action.");
    if (result.status === 409)
      return reply(409, "This upload has changed or is incomplete.");
    if (result.status === 400) return reply(400, "Invalid request.");
    return reply(503, "Could not save. Try again.");
  }
  return uploadOperation
    ? Response.json(await result.json(), {
        headers: privateHeaders,
      })
    : reply(200, "Saved.");
}
