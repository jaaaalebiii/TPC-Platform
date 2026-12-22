import { spawn } from "node:child_process";

const required = ["TPC_APP_ORIGIN", "TPC_SUPABASE_URL", "TPC_SUPABASE_PUBLISHABLE_KEY",
  "TPC_SUPABASE_SERVICE_ROLE_KEY", "TPC_WORKER_DATABASE_URL", "TPC_BETA_EMAILS"];
for (const name of required) if (!process.env[name]) throw Error(`Missing hosted configuration: ${name}`);
for (const name of ["TPC_APP_ORIGIN", "TPC_SUPABASE_URL"]) {
  const url = new URL(process.env[name]);
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash || url.pathname !== "/")
    throw Error(`${name} must be an HTTPS origin`);
}
const emails = process.env.TPC_BETA_EMAILS.split(",").map((email) => email.trim().toLowerCase());
if (emails.length !== 3 || new Set(emails).size !== 3 || emails.some((email) =>
  !/^[a-z0-9_+%-]+(\.[a-z0-9_+%-]+)*@sitpune\.edu\.in$/.test(email)))
  throw Error("Exactly three approved institutional beta emails are required");
const storageKey = process.env.TPC_SUPABASE_SERVICE_ROLE_KEY;
let validStorageKey = /^sb_secret_[A-Za-z0-9_-]{20,}$/.test(storageKey);
if (!validStorageKey) {
  try { validStorageKey = JSON.parse(Buffer.from(storageKey.split(".")[1], "base64url").toString("utf8")).role === "service_role"; }
  catch { validStorageKey = false; }
}
if (!validStorageKey) throw Error("Private Storage requires a server-only Supabase secret key");
const publishableKey = process.env.TPC_SUPABASE_PUBLISHABLE_KEY;
let validPublishable = /^sb_publishable_[A-Za-z0-9_-]+$/.test(publishableKey);
if (!validPublishable) {
  try { validPublishable = JSON.parse(Buffer.from(publishableKey.split(".")[1], "base64url").toString("utf8")).role === "anon"; }
  catch { validPublishable = false; }
}
if (!validPublishable) throw Error("Supabase gateway requires a publishable or legacy anon API key");
const db = new URL(process.env.TPC_WORKER_DATABASE_URL);
if (db.protocol !== "postgresql:" || !/^tpc_photo_worker(?:\.[a-z0-9]+)?$/.test(db.username) || !db.password || db.search || db.hash)
  throw Error("Media worker must use its dedicated PostgreSQL role");
const port = Number(process.env.PORT ?? "10000");
if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error("Invalid Render port");
const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "0.0.0.0", "-p", String(port)], { stdio: "inherit" });
let cleaning = false;
const cleanup = async () => {
  if (cleaning || child.exitCode !== null) return;
  cleaning = true;
  try {
    const { collectPhotos } = await import("../src/server/photo-storage.mjs");
    await collectPhotos();
  } catch {
    console.error("Private media cleanup failed; it will retry while the service is active.");
  } finally { cleaning = false; }
};
const firstCleanup = setTimeout(() => void cleanup(), 30_000);
const cleanupTimer = setInterval(() => void cleanup(), 10 * 60_000);
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => {
  clearTimeout(firstCleanup);
  clearInterval(cleanupTimer);
  child.kill(signal);
});
child.on("exit", (code) => {
  clearTimeout(firstCleanup);
  clearInterval(cleanupTimer);
  process.exitCode = code ?? 1;
});
