import { requireActionOrigin } from "@/server/action-origin";
import { ownProfile, session } from "@/server/access";
import { contestRequest } from "@/server/contest-data";
import { isUuid } from "@/photography";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };
const reply = (status: number, message: string) =>
  Response.json({ message }, { status, headers });

export async function GET(req: Request) {
  const viewer = await session();
  if (!viewer || !(await ownProfile()))
    return reply(401, "Sign in and complete your profile.");
  const query = new URL(req.url).searchParams;
  const id = query.get("id"),
    operation = query.get("operation");
  if (!isUuid(id) || !isUuid(operation))
    return reply(400, "Invalid upload operation.");
  const response = await contestRequest(
    "contest_operation",
    { event_id: id, operation },
    viewer.token,
  ).catch(() => null);
  if (!response?.ok) return reply(503, "Could not check the submission.");
  return Response.json(await response.json(), { headers });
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
  let input;
  try {
    const chunks: Uint8Array[] = [];
    let count = 0;
    if (!req.body) return reply(400, "Invalid request.");
    for await (const chunk of req.body as unknown as AsyncIterable<Uint8Array>) {
      count += chunk.length;
      if (count > 24576) return reply(413, "Contest request is too large.");
      chunks.push(chunk);
    }
    input = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return reply(400, "Invalid request.");
  }
  if (
    !input ||
    typeof input.action !== "string" ||
    !input.payload ||
    typeof input.payload !== "object" ||
    (input.action !== "create" && !isUuid(input.id))
  )
    return reply(400, "Invalid contest request.");
  const result = await contestRequest(
    "contest_apply",
    {
      event_id: input.action === "create" ? null : input.id,
      action: input.action,
      payload: input.payload,
    },
    viewer.token,
  ).catch(() => null);
  if (!result) return reply(503, "Could not save. Try again.");
  if (!result.ok) {
    const error = await result.json().catch(() => ({}));
    if (result.status === 403 || result.status === 401)
      return reply(
        403,
        "You do not have permission, or the submission window is closed.",
      );
    if (error.code === "54000")
      return reply(429, "A contest entry, storage, or rate limit was reached.");
    if (error.code === "23514")
      return reply(
        409,
        [
          "Each entry needs an eligible assigned judge",
          "Complete every required scorecard before approval",
          "Resolve all tied groups before approval",
          "Contest lifecycle transition is unavailable",
        ].includes(error.message)
          ? error.message
          : "This action conflicts with the current contest state or settings.",
      );
    if (result.status === 409)
      return reply(
        409,
        "The contest or submission changed. Reload and try again.",
      );
    if (result.status === 400)
      return reply(400, "Check the contest fields and try again.");
    return reply(503, "Could not save. Try again.");
  }
  return Response.json(await result.json(), { headers });
}
