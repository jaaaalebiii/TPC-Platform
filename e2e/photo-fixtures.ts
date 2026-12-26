import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

export const fixtures = [
  ["first-light", "First Light", "landscape"],
  ["crossing", "Crossing Lines", "street"],
  ["last-bus", "Last Bus Home", "street"],
  ["wind", "Into the Wind", "portrait"],
] as const;

export async function seedPhotos(
  origin: string,
  admin: { id: string; token: string },
) {
  const headers = { origin, cookie: "tpc-session=" + admin.token };
  const send = async (path: string, init: RequestInit) => {
    const result = await fetch(origin + path, {
      ...init,
      headers: { ...headers, ...init.headers },
    });
    if (!result.ok)
      throw Error(
        "Photography fixture failed: " +
          result.status +
          " " +
          (await result.text()),
      );
    return result.json();
  };
  const mutate = (body: object) =>
    send("/api/photography", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  for (const [file, caption, category] of fixtures) {
    const key = createHash("sha256")
      // Version the deterministic local fixture key when its visible fixture
      // content changes; earlier published test rows are immutable.
      .update(admin.id + "/test/photo/m8-phase6c-v1/" + file)
      .digest("hex");
    const operation = key
      .slice(0, 32)
      .replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
    const bytes = await readFile("test-fixtures/photos/" + file + ".webp");
    const {
      id,
      state,
      images: [image],
    } = await mutate({
      operation,
      caption,
      category,
      visibility: "public",
      sizes: [bytes.length],
      hashes: [createHash("sha256").update(bytes).digest("hex")],
      action: "reserve",
    });
    if (state === "published") continue;
    if (!image.ready)
      await send(`/api/photography/upload/${id}/${image.id}`, {
        method: "PUT",
        body: new Uint8Array(bytes),
      });
    await mutate({ id, action: "publish" });
  }
}
