import type { ContestUpload } from "@/contests";

async function contestResponse<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => null);
  if (!response.ok)
    throw Error(data?.message ?? "The contest service could not respond.");
  return data;
}
export async function contestAction<T = unknown>(
  id: string | null,
  action: string,
  payload: object,
  signal?: AbortSignal,
) {
  const response = await fetch("/api/contests", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, action, payload }),
    ...(signal ? { signal } : {}),
  });
  return contestResponse<T>(response);
}
export async function submissionStatus(
  id: string,
  operation: string,
  signal?: AbortSignal,
) {
  const params = new URLSearchParams({ id, operation });
  const response = await fetch("/api/contests?" + params, {
    cache: "no-store",
    ...(signal ? { signal } : {}),
  });
  return contestResponse<ContestUpload | null>(response);
}
export function contestError(reason: unknown) {
  return reason instanceof Error
    ? reason.message
    : "Could not save. Try again.";
}
