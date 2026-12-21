"use server";
import { revalidatePath } from "next/cache";
import { request, session } from "./access";
import { requireActionOrigin } from "./action-origin";

export async function saveEditorial(
  action: string,
  _previous: string,
  form: FormData,
): Promise<string> {
  try {
    await requireActionOrigin();
    const viewer = await session();
    if (!viewer) return "Sign in to continue.";
    const payload = Object.fromEntries(
      [...form].filter(
        ([key, value]) =>
          !key.startsWith("$ACTION") && typeof value === "string",
      ),
    );
    if (action === "announcement") {
      const date = new Date(String(payload.publish_at) + "Z");
      if (Number.isNaN(date.getTime()))
        return "Enter a valid UTC publication time.";
      payload.publish_at = date.toISOString();
    }
    if (JSON.stringify(payload).length > 12000) return "The form is too long.";
    const result = await request("data", "rpc/editorial_write", viewer.token, {
      action,
      payload,
    });
    if (!result.ok)
      return result.status === 403
        ? "You do not have permission, or the photograph is ineligible."
        : "Could not save. Check the fields or refresh and try again.";
    revalidatePath("/", "layout");
    return "Saved.";
  } catch {
    return "Could not save. Try again.";
  }
}
