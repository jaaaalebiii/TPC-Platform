import "server-only";
import { headers } from "next/headers";

export async function requireActionOrigin() {
  const origin = new URL(process.env.TPC_APP_ORIGIN ?? "http://127.0.0.1:3000");
  if ((await headers()).get("origin") !== origin.origin) {
    throw new Error("Untrusted action origin");
  }
  const localHttp =
    origin.protocol === "http:" &&
    ["127.0.0.1", "localhost", "[::1]"].includes(origin.hostname);
  if (!localHttp && origin.protocol !== "https:") {
    throw new Error("Action origin requires HTTPS outside loopback");
  }
  return { secure: !localHttp };
}
