const istOffset = 330 * 60_000;

export function toISTInput(value?: string | null) {
  if (!value) return undefined;
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return undefined;
  return new Date(timestamp + istOffset).toISOString().slice(0, 16);
}

export function fromISTInput(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))
    throw Error("Enter a valid IST date and time.");
  const local = new Date(value + "Z");
  if (!Number.isFinite(local.getTime()) || local.toISOString().slice(0, 16) !== value)
    throw Error("Enter a valid IST date and time.");
  return new Date(local.getTime() - istOffset).toISOString();
}

export function formatIST(value: string) {
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return "Date unavailable";
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(timestamp) + " IST";
}
