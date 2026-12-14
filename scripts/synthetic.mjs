import { randomUUID } from "node:crypto";
import { setTimeout as pause } from "node:timers/promises";
import { database } from "./db.mjs";
export const synthetic = (label = "member") =>
  "m2-" + label + "-" + randomUUID().slice(0, 12) + "@sitpune.edu.in";
export async function auth(path, payload, token) {
  return fetch("http://127.0.0.1:55431/" + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(payload),
  });
}
export async function rest(
  path,
  token,
  payload,
  method = payload ? "POST" : "GET",
) {
  return fetch("http://127.0.0.1:55433/" + path, {
    method,
    headers: {
      ...(token ? { authorization: "Bearer " + token } : {}),
      "Content-Type": "application/json",
    },
    body: payload ? JSON.stringify(payload) : undefined,
  });
}
export async function inbox(email, previous = "") {
  if (!/^m2-[a-z]+-[a-f0-9-]+@sitpune\.edu\.in$/.test(email))
    throw Error("Synthetic mailboxes only");
  const mail = async (path) =>
    (await fetch("http://127.0.0.1:55434/api/v1/" + path)).json();
  for (let i = 0; i < 60; i++) {
    const { messages } = await mail("messages?limit=100");
    const msg = messages.find((m) => m.To.some((t) => t.Address === email));
    if (msg) {
      const code = (await mail("message/" + msg.ID)).Text.match(
        /\b\d{6}\b/,
      )?.[0];
      if (code && code !== previous) return code;
    }
    await pause(200);
  }
  throw Error("Mailpit did not deliver a new code");
}
export async function identity(email = synthetic()) {
  let result = await auth("otp", { email, create_user: true });
  if (result.status === 429) {
    await pause(10500);
    result = await auth("otp", { email, create_user: true });
  }
  if (!result.ok)
    throw Error("Failed to request synthetic OTP: " + result.status);
  const verified = await auth("verify", {
    type: "email",
    email,
    token: await inbox(email),
  });
  if (!verified.ok)
    throw Error("Failed to verify synthetic OTP: " + verified.status);
  const data = await verified.json();
  return {
    email,
    id: data.user.id,
    token: data.access_token,
    refreshToken: data.refresh_token,
  };
}
export const profile = (id) => ({
  username: "photo_" + id.slice(0, 8),
  display_name: "Synthetic photographer",
  bio: "Local fixture",
  interests: "Landscape",
  instagram: "",
  website: "",
  visibility: "private",
});
export async function testAdmin() {
  const db = database(true);
  await db.connect();
  try {
    const { rows } = await db.query(
      "select u.email from auth.users u join public.members m on m.id=u.id where m.title<>'student' and m.status='active' order by m.joined_at",
    );
    if (rows.length > 1)
      throw Error(
        "Use the isolated test stack with one or zero active office bearers",
      );
    const account = await identity(rows[0]?.email ?? synthetic("admin"));
    if (!rows.length)
      await db.query("select internal.bootstrap($1,'president')", [account.id]);
    if (
      !(await (await rest("rpc/own_profile", account.token, {})).json()).length
    ) {
      const saved = await rest("profiles", account.token, profile(account.id));
      if (!saved.ok) throw Error("Fixture onboarding failed " + saved.status);
    }
    return account;
  } finally {
    await db.end();
  }
}
