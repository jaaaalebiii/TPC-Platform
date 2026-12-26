import fs from "node:fs";
import { createHash } from "node:crypto";
import { identity, rest } from "./synthetic.mjs";
import { database } from "./db.mjs";

const { president } = JSON.parse(fs.readFileSync(".tpc/demo-identities.json", "utf8"));
const account = await identity(president);
const base = "http://127.0.0.1:3000";
const files = [
  ["first-light", "First Light · synthetic demonstration", "landscape"],
  ["crossing", "Crossing Lines · synthetic demonstration", "street"],
  ["last-bus", "Last Bus Home · synthetic demonstration", "street"],
];
async function send(path, method, payload, image = false) {
  const result = await fetch(base + path, {
    method, headers: { origin: base, cookie: `tpc-session=${account.token}`,
      ...(!image ? { "Content-Type": "application/json" } : {}) },
    body: image ? payload : JSON.stringify(payload),
  });
  if (!result.ok) throw Error(`Demo content failed at ${path}: HTTP ${result.status}`);
  return result.json();
}
for (const [name, caption, category] of files) {
  const bytes = fs.readFileSync(`test-fixtures/photos/${name}.webp`);
  const key = createHash("sha256").update(`${account.id}/demo/${name}`).digest("hex");
  const operation = `${key.slice(0,8)}-${key.slice(8,12)}-${key.slice(12,16)}-${key.slice(16,20)}-${key.slice(20,32)}`;
  const state = await send("/api/photography", "POST", {
    action: "reserve", operation, caption, category, visibility: "public",
    sizes: [bytes.length], hashes: [createHash("sha256").update(bytes).digest("hex")],
  });
  if (state.state === "published") continue;
  if (!state.images?.[0]?.ready)
    await send(`/api/photography/upload/${state.id}/${state.images[0].id}`, "PUT", bytes, true);
  await send("/api/photography", "POST", { id: state.id, action: "publish" });
}
const marker = ".tpc/demo-editorial-seeded";
if (!fs.existsSync(marker)) {
  const response = await rest("rpc/editorial_write", account.token, {
    action: "club", payload: {
      about: "Synthetic local preview of The Photography Club at SIT Pune.",
      committee: "Synthetic President, Secretary and Treasurer accounts are available for testing.",
      contact: "Local demonstration only — no real student contact information.",
    },
  });
  if (!response.ok) throw Error(`Demo club information failed: HTTP ${response.status}`);
  const db = database();
  await db.connect();
  try {
    const title = "Welcome to the synthetic TPC demo";
    if (!(await db.query("select 1 from editorial.announcements where title=$1", [title])).rowCount) {
      const notice = await rest("rpc/editorial_write", account.token, {
        action: "announcement", payload: {
          title, body: "Explore sample photographs, try student uploads, and review committee workflows. All accounts and images here are synthetic.",
          audience: "public", publish_at: new Date(Date.now() - 60_000).toISOString(),
        },
      });
      if (!notice.ok) throw Error(`Demo announcement failed: HTTP ${notice.status}`);
    }
  } finally { await db.end(); }
  fs.writeFileSync(marker, "1", { flag: "wx" });
}
console.log("Synthetic photographs and club information ready.");
