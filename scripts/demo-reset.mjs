import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
if (process.argv[2] !== "--confirmed") throw Error("Explicit reset confirmation required.");
if (fs.existsSync(".tpc/demo-controller.json")) throw Error("Stop the TPC demo before resetting it.");
const root = path.resolve(".tpc");
const demo = path.join(root, "demo.json");
if (fs.existsSync(demo)) {
  const { id } = JSON.parse(fs.readFileSync(demo, "utf8"));
  if (!/^[a-f0-9]{16}$/.test(id)) throw Error("Invalid demo instance identifier.");
  for (const name of ["local.json", "test.json"]) if (fs.existsSync(path.join(root, name)) &&
    JSON.parse(fs.readFileSync(path.join(root, name), "utf8")).id === id)
    throw Error("Demo identifier matches an existing developer instance. Reset refused.");
  const command = `set -eu; root="$HOME/.local/share/tpc-m2"; target="$root/${id}"; case "$target" in "$root"/*) ;; *) exit 2;; esac; if [ -f "$target/db/postmaster.pid" ]; then echo 'Demo PostgreSQL still appears active. Stop it first.' >&2; exit 3; fi; rm -rf -- "$target"`;
  const result = spawnSync("wsl.exe", ["-d", "Ubuntu", "--", "bash", "-lc", command], { stdio: "inherit" });
  if (result.status !== 0) throw Error("Could not reset the isolated WSL demo database. Local files were preserved.");
}
for (const name of ["objects-demo", "demo.json", "media-demo.json", "demo-identities.json", "demo-editorial-seeded"]) {
  const target = path.resolve(root, name);
  if (path.dirname(target) !== root) throw Error("Unsafe reset path.");
  fs.rmSync(target, { recursive: name === "objects-demo", force: true });
}
console.log("Synthetic demo data was reset. Run START-TPC.bat to regenerate it.");
