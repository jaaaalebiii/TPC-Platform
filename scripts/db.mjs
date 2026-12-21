import { readFileSync } from "node:fs";
import pg from "pg";
export function database(test = false) {
  const { owner } = JSON.parse(
    readFileSync(test ? ".tpc/test.json" : process.env.TPC_LOCAL_MODE === "demo" ? ".tpc/demo.json" : ".tpc/local.json", "utf8"),
  );
  return new pg.Client({
    host: "127.0.0.1",
    port: 55432,
    database: "postgres",
    user: "postgres",
    password: owner,
    connectionTimeoutMillis: 3000,
  });
}
