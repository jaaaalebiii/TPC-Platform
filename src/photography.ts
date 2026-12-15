export const categories = [
  "landscape",
  "street",
  "portrait",
  "wildlife",
  "architecture",
  "other",
] as const;
export const scopes = ["campus", "public", "private"] as const;
export const imageLimit = 20 * 1024 * 1024;
export const photoLimit = 5;
export type Category = (typeof categories)[number];
export type Scope = (typeof scopes)[number];
export const isUuid = (id: unknown): id is string =>
  typeof id === "string" &&
  /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);
export function description(
  caption: unknown,
  category: unknown,
  visibility: unknown,
) {
  if (
    typeof caption !== "string" ||
    !caption.trim() ||
    caption.trim().length > 1200 ||
    !categories.some((value) => value === category) ||
    !scopes.some((value) => value === visibility)
  )
    return null;
  return {
    caption: caption.trim(),
    category: category as Category,
    visibility: visibility as Scope,
  };
}
export function checkedSizes(sizes: unknown): sizes is number[] {
  return (
    Array.isArray(sizes) &&
    sizes.length >= 1 &&
    sizes.length <= photoLimit &&
    sizes.every((n) => Number.isInteger(n) && n > 0 && n <= imageLimit)
  );
}
export const isPhotoHash = (value: unknown): value is string =>
  typeof value === "string" && /^[a-f0-9]{64}$/.test(value);

export type UploadState = {
  operation: string;
  id: string | null;
  state: "draft" | "published" | "closed";
  caption: string | null;
  category: Category | null;
  visibility: Scope | null;
  images: { id: string; ready: boolean; size: number; hash: string | null }[];
};
