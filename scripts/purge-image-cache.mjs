import { lstat, realpath, rm } from "node:fs/promises";
import { join } from "node:path";

// Only Next's disposable image derivative cache is removed.
const root = await realpath(process.cwd());
async function purge(parts) {
  let target = root;
  for (const part of parts) {
    target = join(target, part);
    const entry = await lstat(target).catch((error) => {
      if (error.code === "ENOENT") return null;
      throw error;
    });
    if (!entry) return;
    if (!entry.isDirectory() || entry.isSymbolicLink())
      throw Error("Unexpected Next.js image cache path.");
  }
  await rm(target, { recursive: true, force: true });
  console.log("Purged the Next.js image derivative cache.");
}
await purge([".next", "cache", "images"]);
await purge([".next", "dev", "cache", "images"]);
