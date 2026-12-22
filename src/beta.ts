import { institutional } from "./identity";

export function betaAllowed(email: string, settings: Record<string, string | undefined> = process.env) {
  if (!settings.TPC_SUPABASE_URL) return true;
  const entries = (settings.TPC_BETA_EMAILS ?? "").split(",").map((item) => item.trim().toLowerCase());
  if (entries.length !== 3 || new Set(entries).size !== 3 || entries.some((item) => !institutional(item)))
    throw Error("Hosted preview requires exactly three approved institutional beta emails");
  return entries.includes(email.toLowerCase());
}
