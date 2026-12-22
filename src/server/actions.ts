"use server";
import { cookies } from "next/headers";
import { requireActionOrigin } from "./action-origin";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import {
  cookie,
  request,
  requireAccount,
  verified,
  ownProfile,
} from "./access";
import { institutional, parseProfile, titles, value } from "@/identity";
import { betaAllowed } from "@/beta";

const attempts = new Map<string, number[]>();
function allow(key: string, limit: number, window: number) {
  const now = Date.now();
  for (const [id, times] of attempts)
    if (times.every((time) => time < now - 300000)) attempts.delete(id);
  const recent = (attempts.get(key) ?? []).filter(
    (time) => time > now - window,
  );
  if (recent.length >= limit) return false;
  attempts.set(key, [...recent, now]);
  return true;
}
type Login = { email: string; message: string; error: boolean };
export async function login(_: Login, form: FormData): Promise<Login> {
  const { secure } = await requireActionOrigin();
  const email = institutional(value(form, "email"));
  const mode = value(form, "intent");
  const fail = (message: string): Login => ({
    email: mode === "send" ? "" : (email ?? ""),
    message,
    error: true,
  });
  if (!email) return fail("Use your @sitpune.edu.in email address.");
  if (!betaAllowed(email)) return fail("This preview is limited to approved committee testers.");
  const checking = mode === "verify";
  const code = value(form, "code");
  if (checking && !/^\d{6}$/.test(code)) return fail("Enter all six digits.");
  if (!["send", "verify", "resend"].includes(mode))
    return fail("Invalid request.");
  if (
    !allow("all", 100, 60000) ||
    !allow(
      (checking ? "verify" : "send") + email,
      checking ? 6 : 1,
      checking ? 300000 : 10000,
    )
  )
    return fail("Too many attempts. Wait before trying again.");
  try {
    const result = checking
      ? await request("auth", "verify", undefined, {
          type: "email",
          email,
          token: code,
        })
      : await request("auth", "otp", undefined, { email, create_user: true });
    if (result.status === 429)
      return fail("Too many attempts. Wait before trying again.");
    if (!result.ok)
      return fail(
        checking
          ? "Incorrect or expired code. Try again or request a new one."
          : "Could not send the code. Try again shortly.",
      );
    if (!checking)
      return {
        email,
        error: false,
        message: "Code sent. Check your inbox. It expires in 5 minutes.",
      };
    const credentials = await result.json();
    const token = credentials.access_token;
    if (!token || !(await verified(token)))
      return fail("Account access is unavailable. Contact the committee.");
    (await cookies()).set(cookie, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure,
      maxAge: Math.min(credentials.expires_in, 3600),
    });
  } catch {
    return fail("Sign-in service unavailable. Try again shortly.");
  }
  redirect("/student");
}
export async function logout() {
  await requireActionOrigin();
  const jar = await cookies();
  const token = jar.get(cookie)?.value;
  jar.delete(cookie);
  if (token) {
    const result = await request("auth", "logout?scope=local", token, {}).catch(
      () => null,
    );
    if (!result?.ok && result?.status !== 401)
      redirect("/sign-in?logout=incomplete");
  }
  redirect("/");
}
export async function saveProfile(_: string, form: FormData) {
  await requireActionOrigin();
  const user = await requireAccount("student", true);
  const profile = parseProfile(form);
  if (typeof profile === "string") return profile;
  const existing = await ownProfile();
  const result = await request(
    "data",
    existing ? "profiles?username=eq." + existing.username : "profiles",
    user.token,
    profile,
    existing ? "PATCH" : "POST",
  ).catch(() => null);
  if (result?.status === 409) return "That username is taken. Choose another.";
  if (
    !result?.ok ||
    (existing
      ? !result.headers.get("content-range")?.endsWith("/1")
      : result.status !== 201)
  )
    return "Could not save your profile. Check your details and try again.";
  revalidatePath("/", "layout");
  if (!existing) redirect("/student");
  return "Profile saved.";
}
export async function changeMember(_: string, form: FormData) {
  await requireActionOrigin();
  const user = await requireAccount("admin");
  const target_id = value(form, "target"),
    expected_title = value(form, "title"),
    expected_status = value(form, "status"),
    next_title = value(form, "newTitle"),
    next_status = value(form, "newStatus");
  if (
    !/^[a-f0-9-]{36}$/.test(target_id) ||
    ![next_title, expected_title].every((v) =>
      titles.some((title) => title === v),
    ) ||
    ![next_status, expected_status].every((v) =>
      ["active", "suspended"].includes(v),
    ) ||
    !form.has("confirm")
  )
    return "Check your selection and confirm the change.";
  if (expected_status === next_status && expected_title === next_title)
    return "Select a change first.";
  const result = await request("data", "rpc/manage_member", user.token, {
    target_id,
    expected_title,
    expected_status,
    next_title,
    next_status,
  }).catch(() => null);
  if (!result?.ok)
    return result?.status === 400
      ? "Keep at least one active administrator."
      : "Change denied or outdated. Reload and check your permissions.";
  revalidatePath("/", "layout");
  if (target_id === user.id) redirect("/");
  return "Membership updated.";
}

export async function moderateAvatar(_: string, form: FormData) {
  await requireActionOrigin();
  const actor = await requireAccount("admin");
  const member = value(form, "member");
  const hidden = value(form, "hidden");
  const reason = value(form, "reason");
  if (!/^[a-f0-9-]{36}$/.test(member) || !["true", "false"].includes(hidden) ||
      !reason || reason.length > 500)
    return "Enter a reason and valid action.";
  const response = await request("data", "rpc/avatar_moderate", actor.token, {
    member, hidden: hidden === "true", reason,
  }).catch(() => null);
  if (!response?.ok) return "Could not moderate this picture. Check the account and retry.";
  revalidatePath("/", "layout");
  return hidden === "true" ? "Profile picture hidden." : "Profile picture restored.";
}
