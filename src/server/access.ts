import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { institutional, titles, type Member, type Profile } from "@/identity";
import { betaAllowed } from "@/beta";
import { serviceEndpoint, serviceHeaders } from "@/service-endpoints";

export const cookie = "tpc-session";
export function request(
  service: "auth" | "data",
  path: string,
  token?: string,
  body?: object,
  method = body ? "POST" : "GET",
) {
  return fetch(
    serviceEndpoint(service, path),
    {
      method,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
      headers: {
        "Content-Type": "application/json",
        ...serviceHeaders(),
        ...(token ? { Authorization: "Bearer " + token } : {}),
        ...(path.startsWith("profiles") && body
          ? { Prefer: "return=minimal,count=exact" }
          : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    },
  );
}
async function rows<T>(
  path: string,
  token?: string,
  body?: object,
): Promise<T[]> {
  const result = await request("data", path, token, body);
  if (!result.ok) throw Error("Member data could not be loaded.");
  return result.json();
}
export async function verified(token: string) {
  if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token) || token.length > 4096)
    return null;
  const result = await request("auth", "user", token);
  if (!result.ok) return null;
  const user = await result.json();
  if (!user.email_confirmed_at || !institutional(user.email ?? "") || !betaAllowed(user.email ?? "")) return null;
  const [member] = await rows<Member>("members?select=id,title,status", token);
  if (
    !member ||
    member.id !== user.id ||
    member.status !== "active" ||
    !titles.includes(member.title)
  )
    return null;
  return {
    id: member.id,
    token,
    title: member.title,
    admin: member.title !== "student",
  };
}
// React cache is scoped to this server render, never shared across requests.
export const session = cache(async () => {
  const token = (await cookies()).get(cookie)?.value;
  return token ? verified(token) : null;
});
export const publicProfileFields =
  "username,display_name,interests,bio,instagram,website";
export const ownProfile = cache(async () => {
  const account = await session();
  if (!account) redirect("/sign-in");
  return (await rows<Profile>("rpc/own_profile", account.token, {}))[0];
});
export async function requireAccount(
  area: "admin" | "student",
  onboarding = false,
) {
  const user = await session();
  if (!user) redirect("/sign-in");
  if (area === "admin" && !user.admin) redirect("/student");
  if (!onboarding && !(await ownProfile())) redirect("/student/profile");
  return user;
}
export async function directory(page: number) {
  const actor = await requireAccount("admin");
  return rows<Member>("rpc/directory", actor.token, { page_number: page });
}
export async function visibleProfile(username: string) {
  if (!/^[a-z][a-z0-9_]{2,29}$/.test(username)) return;
  const user = await session();
  return (
    await rows<Omit<Profile, "visibility">>(
      "profiles?select=" + publicProfileFields + "&username=eq." + username,
      user?.token,
    )
  )[0];
}
