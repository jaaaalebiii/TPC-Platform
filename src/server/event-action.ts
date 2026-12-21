"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { request, session } from "./access";
import { requireActionOrigin } from "./action-origin";
import { isUuid } from "@/photography";

export async function saveEvent(
  action: string,
  _previous: string,
  form: FormData,
): Promise<string> {
  let created: string | null = null;
  try {
    await requireActionOrigin();
    const viewer = await session();
    if (!viewer) return "Sign in to continue.";
    const payload = Object.fromEntries(
      [...form].filter(
        ([name, value]) =>
          !name.startsWith("$ACTION") && typeof value === "string",
      ),
    );
    if (action === "create" || action === "edit") {
      for (const field of ["opens", "deadline", "starts", "ends"]) {
        const date = new Date(String(payload[field]) + "Z");
        if (Number.isNaN(date.getTime())) return "Enter valid UTC dates.";
        payload[field] = date.toISOString();
      }
    }
    const id = payload.id;
    if (
      (action !== "create" && !isUuid(id)) ||
      JSON.stringify(payload).length > 16000
    )
      return "Check the event fields.";
    const result = await request("data", "rpc/event_apply", viewer.token, {
      event_id: action === "create" ? null : id,
      action,
      payload,
    });
    if (!result.ok) {
      const error = await result.json().catch(() => ({}));
      if (result.status === 401 || result.status === 403)
        return "You do not have permission for this event.";
      if (
        [
          "Registration is closed",
          "Cancellation is closed",
          "Capacity cannot be below confirmed registrations",
          "Poster must be public and consented",
        ].includes(error.message)
      )
        return error.message + ".";
      if (error.code === "54000")
        return "The event registration limit has been reached.";
      if (result.status === 409)
        return "The event changed. Reload and try again.";
      return "Could not save. Check the fields and event timing.";
    }
    const data = await result.json();
    if (action === "create" && isUuid(data.id)) created = data.id;
    revalidatePath("/", "layout");
  } catch {
    return "Could not save. Try again.";
  }
  if (created) redirect(`/admin/events/${created}`);
  return "Saved.";
}
