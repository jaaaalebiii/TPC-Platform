import fs from "node:fs";
import { randomBytes } from "node:crypto";
import { database } from "./db.mjs";
import { identity, rest } from "./synthetic.mjs";

const path = ".tpc/demo-identities.json";
const labels = ["student", "president", "secretary", "treasurer"];
const names = {
  student: "Synthetic Student Photographer",
  president: "Synthetic Club President",
  secretary: "Synthetic Club Secretary",
  treasurer: "Synthetic Club Treasurer",
};
const identities = fs.existsSync(path) ? JSON.parse(fs.readFileSync(path, "utf8")) :
  Object.fromEntries(labels.map(label => [label,
    `m2-${label}-${randomBytes(6).toString("hex")}@sitpune.edu.in`]));
if (!labels.every(label => new RegExp(`^m2-${label}-[a-f0-9]{12}@sitpune\\.edu\\.in$`).test(identities[label])))
  throw Error("Invalid demo identity file; no accounts were changed.");
if (!fs.existsSync(path)) fs.writeFileSync(path, JSON.stringify(identities, null, 2), { flag: "wx", mode: 0o600 });
const db = database();
await db.connect();
try {
  for (const label of labels) {
    const email = identities[label];
    const existing = (await db.query("select u.id,m.title,m.status from auth.users u join public.members m on m.id=u.id where u.email=$1", [email])).rows[0];
    if (existing?.status === "suspended") throw Error(`Synthetic ${label} account is suspended; review it as an administrator before continuing.`);
    if (existing?.title === label) continue;
    const user = await identity(email);
    const profile = await rest("rpc/own_profile", user.token, {});
    if (!profile.ok) throw Error(`Could not read ${label} profile`);
    if (!(await profile.json()).length) {
      const result = await rest("profiles", user.token, {
        username: `demo_${label}`, display_name: names[label],
        bio: "Synthetic local demonstration account", interests: "Photography",
        visibility: label === "student" ? "campus" : "public",
      });
      if (!result.ok) throw Error(`Could not create ${label} profile: ${result.status}`);
    }
    if (label === "president") {
      await db.query("select internal.bootstrap($1,'president')", [user.id]);
    } else if (label !== "student") {
      const president = await identity(identities.president);
      const result = await rest("rpc/manage_member", president.token, {
        target_id: user.id, expected_title: "student", expected_status: "active",
        next_title: label, next_status: "active",
      });
      if (!result.ok) throw Error(`Could not appoint ${label}: ${result.status}`);
    }
  }
  console.log("Synthetic demo accounts ready:");
  for (const label of labels) console.log(`  ${label}: ${identities[label]}`);
} finally { await db.end(); }
