const pattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const extensions = { small: "webp", medium: "webp", large: "webp", original: "bin" };
export const bucket = "tpc-private-media";
function storageHeaders(key) {
  if (typeof key !== "string") throw Error("Private Storage requires a server-only secret key");
  // Current Supabase secret keys are opaque and must only be sent as apikey.
  if (/^sb_secret_[A-Za-z0-9_-]{20,}$/.test(key)) return { apikey: key };
  // Legacy service_role keys are JWTs; reject anon/user JWTs before using them.
  try {
    const claims = JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString("utf8"));
    if (claims.role === "service_role") return { apikey: key, Authorization: "Bearer " + key };
  } catch {}
  throw Error("Private Storage requires a Supabase server-only secret key");
}
export function createCloudObjects({ url, key, fetchImpl = fetch }) {
  const base = new URL(url);
  const authHeaders = storageHeaders(key);
  if (base.protocol !== "https:" || base.pathname !== "/" || base.search || base.hash || base.username || base.password)
    throw Error("Private Storage requires an HTTPS Supabase origin and server-only key");
  const prefix = base.origin + "/storage/v1/object/";
  const filename = (id, variant) => {
    if (!pattern.test(id) || !Object.hasOwn(extensions, variant)) throw Error("Invalid private object key");
    return id + "." + variant + "." + extensions[variant];
  };
  async function send(path, init) {
    const response = await fetchImpl(prefix + path, {
      ...init, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(30000),
      headers: { ...authHeaders, ...init.headers },
    });
    return response;
  }
  return {
    async put(id, variant, bytes) {
      const response = await send(bucket + "/" + filename(id, variant), {
        method: "POST", body: bytes,
        headers: { "Content-Type": variant === "original" ? "application/octet-stream" : "image/webp", "x-upsert": "false" },
      });
      if (!response.ok) throw Error("Private object upload failed: " + response.status);
    },
    async read(id, variant) {
      const response = await send("authenticated/" + bucket + "/" + filename(id, variant), { method: "GET" });
      if (!response.ok) throw Error("Private object read failed: " + response.status);
      return Buffer.from(await response.arrayBuffer());
    },
    async remove(id, variant) {
      const response = await send(bucket + "/" + filename(id, variant), { method: "DELETE" });
      if (!response.ok && response.status !== 404) throw Error("Private object removal failed: " + response.status);
    },
    async old(cutoff) {
      const entries = [];
      for (let offset = 0; offset < 10000; offset += 100) {
        const response = await send("list/" + bucket, { method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prefix: "", limit: 100, offset, sortBy: { column: "created_at", order: "asc" } }),
        });
        if (!response.ok) throw Error("Private object listing failed: " + response.status);
        const page = await response.json();
        if (!Array.isArray(page) || page.length > 100) throw Error("Invalid private object listing");
        for (const item of page) {
          const match = typeof item.name === "string" && item.name.match(/^([0-9a-f-]{36})\.(small|medium|large|original)\.(webp|bin)$/);
          if (match && item.name === filename(match[1], match[2]) && Date.parse(item.created_at) < cutoff)
            entries.push({ key: match[1], variant: match[2] });
        }
        if (page.length < 100) return entries;
      }
      throw Error("Private object listing exceeded cleanup page limit");
    },
  };
}
