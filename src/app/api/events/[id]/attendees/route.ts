import { request, session } from "@/server/access";
import { isUuid } from "@/photography";
import { csvCell } from "@/events";
import { formatIST } from "@/time";

export const dynamic = "force-dynamic";
const privateHeaders = {
  "Cache-Control": "private, no-store",
  Vary: "Cookie",
  "X-Content-Type-Options": "nosniff",
};
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const viewer = await session();
  if (!viewer)
    return new Response("Sign in.", { status: 401, headers: privateHeaders });
  if (!viewer.admin)
    return new Response("Forbidden", { status: 403, headers: privateHeaders });
  const { id } = await params;
  if (!isUuid(id))
    return new Response("Not found", { status: 404, headers: privateHeaders });
  const result = await request("data", "rpc/event_export", viewer.token, {
    event_id: id,
  }).catch(() => null);
  if (!result?.ok)
    return new Response("Could not export attendees.", {
      status: result?.status === 403 ? 403 : 503,
      headers: privateHeaders,
    });
  const rows = (await result.json()) as Record<string, unknown>[];
  const fields = [
    "username",
    "display_name",
    "status",
    "attendance",
    "registered_at_ist",
  ];
  const csv = [
    fields.join(","),
    ...rows.map((row) => fields.map((field) => csvCell(
      field === "registered_at_ist" ? formatIST(String(row.queued_at)) : row[field],
    )).join(",")),
  ].join("\r\n");
  return new Response(csv, {
    headers: {
      ...privateHeaders,
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="event-${id}-attendees.csv"`,
    },
  });
}
