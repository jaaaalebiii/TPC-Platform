import fs from "node:fs";
import net from "node:net";
import { spawn } from "node:child_process";
import { setTimeout as pause } from "node:timers/promises";

const command = process.argv[2];
const dir = ".tpc";
const statePath = `${dir}/demo-controller.json`;
const stopPath = `${dir}/demo-stop`;
const env = { ...process.env, TPC_LOCAL_MODE: "demo", TPC_APP_ORIGIN: "http://127.0.0.1:3000" };
fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
if (command === "stop") {
  if (!fs.existsSync(statePath)) { console.log("TPC demo is not running."); process.exit(0); }
  fs.writeFileSync(stopPath, "stop");
  console.log("Stop requested for the TPC demo. Its window will close after services exit.");
  process.exit(0);
}
if (command !== "start") throw Error("Use start or stop.");
if (fs.existsSync(statePath)) {
  const { pid } = JSON.parse(fs.readFileSync(statePath, "utf8"));
  try { process.kill(pid, 0); throw Error("TPC demo is already running. Use STOP-TPC.bat first."); }
  catch (error) { if (error.code !== "ESRCH") throw error; }
  fs.rmSync(statePath);
}
const ports = [3000, 55431, 55432, 55433, 55434, 55435, 55436];
const occupied = async (port) => new Promise(resolve => {
  const socket = net.connect({ host: "127.0.0.1", port });
  socket.once("connect", () => { socket.destroy(); resolve(true); });
  socket.once("error", () => resolve(false));
  socket.setTimeout(1500, () => { socket.destroy(); resolve(true); });
});
for (const port of ports) if (await occupied(port))
  throw Error(`Port ${port} is in use. Close the other local stack, then run START-TPC.bat again. No data was changed.`);
fs.rmSync(stopPath, { force: true });
fs.writeFileSync(statePath, JSON.stringify({ pid: process.pid }), { flag: "wx", mode: 0o600 });
let backend, app, stopping = false;
const healthy = async (url) => fetch(url, { signal: AbortSignal.timeout(2000) }).then(r => r.ok).catch(() => false);
async function waitFor(url, label, child) {
  for (let i = 0; i < 180; i++) {
    if (child.exitCode !== null || child.signalCode !== null) throw Error(`${label} exited during startup.`);
    if (await healthy(url)) return;
    await pause(500);
  }
  throw Error(`${label} did not become healthy.`);
}
function run(script) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script], { stdio: "inherit", env });
    child.once("exit", code => code === 0 ? resolve() : reject(Error(`${script} exited with ${code}`)));
  });
}
async function shutdown() {
  if (stopping) return;
  stopping = true;
  console.log("Stopping TPC demo...");
  if (app && app.exitCode === null && app.signalCode === null) app.kill();
  if (backend && backend.exitCode === null && backend.signalCode === null) {
    fs.writeFileSync(".tpc/stop", "");
    for (let i = 0; i < 40 && backend.exitCode === null && backend.signalCode === null; i++) await pause(250);
  }
  fs.rmSync(statePath, { force: true });
  fs.rmSync(stopPath, { force: true });
}
process.once("SIGINT", () => void shutdown());
process.once("SIGTERM", () => void shutdown());
try {
  console.log("Starting isolated PostgreSQL, Auth, PostgREST and Mailpit. First launch may download verified backend packages.");
  backend = spawn(process.execPath, ["scripts/local.mjs"], { stdio: "inherit", env });
  await waitFor("http://127.0.0.1:55431/health", "Authentication", backend);
  await waitFor("http://127.0.0.1:55433/", "Database API", backend);
  await waitFor("http://127.0.0.1:55434/api/v1/messages", "Mailpit", backend);
  // Local migration loop completes before the service-ready line; wait for the marker through the API.
  await run("scripts/demo-seed.mjs");
  await run("scripts/purge-image-cache.mjs");
  app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "-H", "127.0.0.1", "-p", "3000"], { stdio: "inherit", env });
  await waitFor("http://127.0.0.1:3000/", "TPC website", app);
  await run("scripts/demo-content.mjs");
  console.log("\nTPC demo ready: http://127.0.0.1:3000\nMailpit: http://127.0.0.1:55434");
  const accounts = JSON.parse(fs.readFileSync(".tpc/demo-identities.json", "utf8"));
  for (const [role, email] of Object.entries(accounts)) console.log(`${role}: ${email}`);
  console.log("Select an account at Sign in; its six-digit code appears in Mailpit. Keep this window open.");
  for (const url of ["http://127.0.0.1:3000", "http://127.0.0.1:55434"])
    spawn("cmd.exe", ["/c", "start", "", url], { stdio: "ignore", windowsHide: true });
  while (!fs.existsSync(stopPath) && backend.exitCode === null && backend.signalCode === null && app.exitCode === null && app.signalCode === null) await pause(500);
} catch (error) { console.error("TPC demo startup failed:", error.message); process.exitCode = 1; }
finally { await shutdown(); }
