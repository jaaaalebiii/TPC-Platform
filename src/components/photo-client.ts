import type { UploadState } from "@/photography";

export async function photoMutation<T = unknown>(
  body: object,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch("/api/photography", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    ...(signal ? { signal } : {}),
  });
  return readResponse<T>(response);
}

async function readResponse<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => null);
  if (!response.ok)
    throw Error(data?.message ?? "Could not reach the photography service.");
  return data;
}

export async function photoUploads(operation?: string, signal?: AbortSignal) {
  const path = operation
    ? "/api/photography?operation=" + encodeURIComponent(operation)
    : "/api/photography";
  const response = await fetch(path, {
    cache: "no-store",
    ...(signal ? { signal } : {}),
  });
  return readResponse<UploadState[]>(response);
}
