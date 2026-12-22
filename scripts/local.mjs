import { spawn } from "node:child_process";
import { randomBytes, createHash } from "node:crypto";
import fs from "node:fs";
import { setTimeout as pause } from "node:timers/promises";
import { database } from "./db.mjs";
fs.mkdirSync(".tpc", { recursive: true, mode: 0o700 });
if (process.argv[2] === "stop") {
  fs.writeFileSync(".tpc/stop", "");
  process.exit();
}
const test = process.argv[2] === "test";
const demo = !test && process.env.TPC_LOCAL_MODE === "demo";
const path = test ? ".tpc/test.json" : demo ? ".tpc/demo.json" : ".tpc/local.json";
const key = () => randomBytes(32).toString("hex");
if (!fs.existsSync(path))
  fs.writeFileSync(
    path,
    JSON.stringify({
      id: key().slice(0, 16),
      owner: key(),
      auth: key(),
      rest: key(),
      signing: key(),
    }),
    { mode: 0o600, flag: "wx" },
  );
const keys = JSON.parse(fs.readFileSync(path, "utf8"));
if (!Object.values(keys).every((k) => /^[a-f0-9]{16,64}$/.test(k)))
  throw Error("Invalid local parameters");
const windows = process.platform === "win32";
const child = spawn(
  windows ? "wsl.exe" : "bash",
  windows
    ? ["-d", "Ubuntu", "--", "bash", "scripts/stack.sh"]
    : ["scripts/stack.sh"],
  { stdio: ["pipe", "pipe", "inherit"] },
);
const send = (message) => child.stdin.write(message + "\n");
send([keys.id, keys.owner, keys.auth, keys.rest, keys.signing, test ? "test" : "local"].join(" "));
let migrated = false,
  ready = false;
child.stdout.on("data", (b) => {
  if (b.toString().includes("AUTH_READY")) migrated = true;
  if (b.toString().includes("DATABASE_READY")) ready = true;
});
async function waitFor(test, label) {
  for (let i = 0; i < 300; i++) {
    if (child.exitCode !== null)
      throw Error("Local process stopped during " + label);
    if (await test()) return;
    await pause(500);
  }
  throw Error("Timeout waiting for " + label);
}
const check = (url) =>
  fetch("http://127.0.0.1:" + url, { signal: AbortSignal.timeout(1500) })
    .then((r) => r.ok)
    .catch(() => false);
const db = database(test);
try {
  await waitFor(() => ready, "PostgreSQL");
  await waitFor(async () => {
    const probe = database(test);
    try {
      await probe.connect();
      return true;
    } catch {
      return false;
    } finally {
      await probe.end();
    }
  }, "WSL PostgreSQL relay");
  await db.connect();
  if (
    !(await db.query("select 1 from pg_roles where rolname='authenticator'"))
      .rowCount
  ) {
    await db.query(`begin;
create role anon nologin;
create role authenticated nologin;
create role authenticator noinherit login password '${keys.rest}';
grant anon,authenticated to authenticator;
create role supabase_auth_admin noinherit login password '${keys.auth}';
create schema auth authorization supabase_auth_admin;
alter role supabase_auth_admin set search_path=auth;
revoke create on schema public from public;
create schema internal;
create table internal.migrations(name text primary key,digest text not null);
commit;`);
  }
  send("auth");
  await waitFor(() => migrated, "Supabase Auth migrations");
  for (const file of fs
    .readdirSync("supabase/migrations")
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    const sql = fs.readFileSync("supabase/migrations/" + file, "utf8");
    const hash = createHash("sha256").update(sql).digest("hex");
    const [existing] = (
      await db.query("select digest from internal.migrations where name=$1", [
        file,
      ])
    ).rows;
    if (existing) {
      if (existing.digest !== hash)
        throw Error("Applied migration changed: " + file);
      continue;
    }
    await db.query("begin");
    await db.query(sql);
    await db.query("insert into internal.migrations values ($1,$2)", [
      file,
      hash,
    ]);
    await db.query("commit");
    console.log("Migrated", file);
  }
  const mediaPath = test ? ".tpc/media-test.json" : demo ? ".tpc/media-demo.json" : ".tpc/media-local.json";
  if (!fs.existsSync(mediaPath))
    fs.writeFileSync(mediaPath, JSON.stringify({ password: key() }), {
      mode: 0o600,
      flag: "wx",
    });
  const { password } = JSON.parse(fs.readFileSync(mediaPath, "utf8"));
  if (!/^[a-f0-9]{64}$/.test(password))
    throw Error("Invalid media worker configuration");
  await db.query(`alter role tpc_photo_worker password '${password}'`);
  if (process.env.TPC_PHOTO_QUOTA_BYTES !== undefined) {
    const bytes = Number(process.env.TPC_PHOTO_QUOTA_BYTES);
    if (!Number.isSafeInteger(bytes) || bytes < 5242880)
      throw Error("TPC_PHOTO_QUOTA_BYTES must be at least 5242880");
    await db.query("update internal.photo_limits set quota_bytes=$1", [bytes]);
  }
  await db.end();
  send("rest");
  await waitFor(() => check("55431/health"), "Supabase Auth");
  await waitFor(() => check("55433/"), "PostgREST");
  await waitFor(() => check("55434/api/v1/messages"), "Mailpit");
  fs.rmSync(".tpc/stop", { force: true });
  if (test) process.env.TPC_MEDIA_TEST = "1";
  const { collectPhotos } = await import("../src/server/photo-storage.mjs");
  let lastCleanup = 0;
  const cleanup = () => {
    lastCleanup = Date.now();
    void collectPhotos().catch(() =>
      console.error(
        "Photo cleanup failed. Retry with npm run local:photos:cleanup.",
      ),
    );
  };
  cleanup();
  console.log("TPC local services ready. Mailpit http://127.0.0.1:55434");
  const stop = () => {
    clearInterval(timer);
    child.stdin.end("stop\n");
  };
  const timer = setInterval(() => {
    if (fs.existsSync(".tpc/stop") || child.exitCode !== null) stop();
    else if (Date.now() - lastCleanup > 900_000) cleanup();
  }, 1000);
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
} catch (error) {
  child.stdin.end();
  await db.end().catch(() => {});
  throw error;
}
