type Service = "auth" | "data";
type Settings = Record<string, string | undefined>;

const local = {
  auth: "http://127.0.0.1:55431",
  data: "http://127.0.0.1:55433",
};
const loopback = (host: string) =>
  ["127.0.0.1", "localhost", "[::1]"].includes(host);

export function serviceEndpoint(
  service: Service,
  path: string,
  settings: Settings = process.env,
) {
  const app = new URL(settings.TPC_APP_ORIGIN ?? "http://127.0.0.1:3000");
  const configured = settings[service === "auth" ? "TPC_AUTH_URL" : "TPC_DATA_URL"];
  if (!configured && !loopback(app.hostname))
    throw Error("Nonlocal application requires configured service URLs");
  const base = new URL(configured ?? local[service]);
  if (
    !["http:", "https:"].includes(base.protocol) ||
    (base.protocol !== "https:" && !loopback(base.hostname)) ||
    base.username ||
    base.password ||
    base.search ||
    base.hash
  )
    throw Error("Service URL must be HTTPS or loopback HTTP without credentials");
  return base.toString().replace(/\/+$/, "") + "/" + path;
}
