import {
  mkdir,
  readFile,
  writeFile,
  stat,
  readdir,
  unlink,
} from "node:fs/promises";
import { join } from "node:path";
import pg from "pg";

export const variants = { small: 400, medium: 1000, large: 2400 };
const namespace = process.env.TPC_MEDIA_TEST === "1" ? "test" : "local";
const root = join(process.cwd(), ".tpc", "objects-" + namespace);
const keyPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
function filename(key, variant) {
  if (!keyPattern.test(key) || !Object.hasOwn(variants, variant))
    throw Error("Invalid object key");
  return key + "." + variant + ".webp";
}
// Only the application and local maintenance process have filesystem access.
// Each processing lease owns a fresh immutable set of object keys.
export const objects = {
  async put(key, variant, bytes) {
    await mkdir(root, { recursive: true, mode: 0o700 });
    await writeFile(join(root, filename(key, variant)), bytes, {
      flag: "wx",
      mode: 0o600,
    });
  },
  async read(key, variant) {
    return readFile(join(root, filename(key, variant)));
  },
  async remove(key, variant) {
    try {
      await unlink(join(root, filename(key, variant)));
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  },
  async old(cutoff) {
    const names = await readdir(root).catch((error) => {
      if (error.code === "ENOENT") return [];
      throw error;
    });
    const result = [];
    for (const name of names) {
      const [key, variant, extension] = name.split(".");
      if (
        !keyPattern.test(key) ||
        !Object.hasOwn(variants, variant) ||
        extension !== "webp" ||
        name !== filename(key, variant)
      )
        continue;
      const entry = await stat(join(root, name)).catch((error) => {
        if (error.code === "ENOENT") return null;
        throw error;
      });
      if (entry?.isFile() && entry.mtimeMs < cutoff)
        result.push({ key, variant });
    }
    return result;
  },
};
let pool;
export async function queryWorker(sql, args) {
  if (!pool) {
    const { password } = JSON.parse(
      await readFile(
        join(process.cwd(), ".tpc", "media-" + namespace + ".json"),
        "utf8",
      ),
    );
    pool ??= new pg.Pool({
      host: "127.0.0.1",
      port: 55432,
      database: "postgres",
      user: "tpc_photo_worker",
      password,
      max: 2,
      connectionTimeoutMillis: 3000,
      statement_timeout: 10000,
      allowExitOnIdle: true,
    });
  }
  return pool.query(sql, args);
}
export async function persistPhotoAttempt(
  id,
  key,
  output,
  metadata,
  { store = objects, query = queryWorker } = {},
) {
  let saved = false;
  try {
    let width, height;
    const written = new Set();
    for await (const entry of output) {
      if (written.has(entry.variant)) throw Error("Duplicate image variant");
      await store.put(key, entry.variant, entry.bytes);
      written.add(entry.variant);
      width = entry.width;
      height = entry.height;
    }
    if (written.size !== Object.keys(variants).length)
      throw Error("Missing image variants");
    const {
      rows: [result],
    } = await query("select internal.photo_finish($1,$2,$3,$4,$5) as saved", [
      id,
      key,
      width,
      height,
      metadata,
    ]);
    saved = result?.saved === true;
    return saved;
  } finally {
    if (!saved) {
      // A failed response may follow a successful commit. Only remove keys
      // PostgreSQL confirms are no longer referenced by a lease or ready row.
      await query("select internal.photo_release($1,$2)", [id, key]).catch(
        () => {},
      );
      const unused = await query(
        "select internal.photo_unused($1::uuid[]) as key",
        [[key]],
      ).catch(() => null);
      if (unused?.rows.some((row) => row.key === key))
        await Promise.allSettled(
          Object.keys(variants).map((variant) => store.remove(key, variant)),
        );
    }
  }
}
export async function collectPhotos(now = Date.now()) {
  const {
    rows: [{ count: drafts }],
  } = await queryWorker("select internal.photo_reap() as count");
  const old = await objects.old(now - 10 * 60_000);
  let removed = 0;
  for (let i = 0; i < old.length; i += 100) {
    const batch = old.slice(i, i + 100);
    const { rows } = await queryWorker(
      "select internal.photo_unused($1::uuid[]) as key",
      [batch.map((x) => x.key)],
    );
    const unused = new Set(rows.map((x) => x.key));
    for (const { key, variant } of batch)
      if (unused.has(key)) {
        await objects.remove(key, variant);
        removed++;
      }
  }
  return { drafts, removed };
}
