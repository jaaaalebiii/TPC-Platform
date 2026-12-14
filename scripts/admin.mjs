import { database } from "./db.mjs";
const [id, title] = process.argv.slice(2);
if (
  !/^[0-9a-f-]{36}$/.test(id ?? "") ||
  !["president", "secretary", "treasurer"].includes(title)
)
  throw Error("Supply the verified member UUID and office title.");
const db = database();
await db.connect();
try {
  await db.query("select internal.bootstrap($1,$2)", [id, title]);
  console.log("Initial appointment recorded.");
} finally {
  await db.end();
}
