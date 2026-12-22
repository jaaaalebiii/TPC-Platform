type Service = "auth" | "data";
type Settings = Record<string, string | undefined>;

const local = {
  auth: "http://127.0.0.1:55431",
  data: "http://127.0.0.1:55433",
};
const loopback = (host: string) =>
  ["127.0.0.1", "localhost", "[::1]"].includes(host);
function publishableKey(key: string) {
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return true;
  if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(key)) return false;
  const encoded = key.split(".")[1];
  if (!encoded) return false;
  try {
    return JSON.parse(atob(encoded.replace(/-/g, "+").replace(/_/g, "/"))).role === "anon";
  } catch { return false; }
}

export function serviceEndpoint(
  service: Service,
  path: string,
  settings: Settings = process.env,
) {
  const app = new URL(settings.TPC_APP_ORIGIN ?? "http://127.0.0.1:3000");
  const gateway = settings.TPC_SUPABASE_URL;
  if (gateway) {
    const base = new URL(gateway);
    if (base.protocol !== "https:" || base.username || base.password || base.search || base.hash || base.pathname !== "/")
      throw Error("Hosted Supabase gateway must be an HTTPS origin");
    if (!settings.TPC_SUPABASE_PUBLISHABLE_KEY || !publishableKey(settings.TPC_SUPABASE_PUBLISHABLE_KEY))
      throw Error("Hosted Supabase requires a publishable or legacy anon API key");
    return base.origin + (service === "auth" ? "/auth/v1/" : "/rest/v1/") + path;
  }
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

export function serviceHeaders(settings: Settings = process.env) {
  if (!settings.TPC_SUPABASE_URL) return {};
  // The gateway key identifies the project; a user's JWT remains the bearer credential.
  serviceEndpoint("data", "", settings);
  return { apikey: settings.TPC_SUPABASE_PUBLISHABLE_KEY! };
}
