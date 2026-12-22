import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { synthetic, inbox, identity, rest } from "../scripts/synthetic.mjs";
import { asAdmin } from "./session";

test("profile Server Action rejects untrusted and missing origins", async ({
  page,
}) => {
  const user = await identity();
  await page
    .context()
    .addCookies([
      { name: "tpc-session", value: user.token, url: "http://127.0.0.1:3100" },
    ]);
  await page.goto("/student/profile");
  await page.getByLabel("Username").fill("origin_" + user.id.slice(0, 8));
  await page.getByLabel("Display name").fill("Origin regression fixture");
  // Capture this legitimate form submission before it reaches the server.
  await page.route("**/student/profile", async (route) => {
    if (route.request().method() === "POST") await route.abort();
    else await route.continue();
  });
  const [action] = await Promise.all([
    page.waitForRequest(
      (request) =>
        request.method() === "POST" && !!request.headers()["next-action"],
    ),
    page.getByRole("button", { name: "Create profile" }).click(),
  ]);
  const body = action.postDataBuffer();
  expect(body).not.toBeNull();
  const content = action.headers();
  const actionHeaders = {
    "content-type": content["content-type"]!,
    "next-action": content["next-action"]!,
  };
  const variants: Record<string, string>[] = [
    { origin: "https://different.example" },
    { origin: "https://" + new URL(action.url()).host },
    { origin: "null" },
    {},
    {
      origin: "https://different.example",
      "x-forwarded-host": "different.example",
    },
  ];
  for (const headers of variants) {
    const response = await page.request.post(action.url(), {
      data: body!,
      headers: { ...actionHeaders, ...headers },
      maxRedirects: 0,
    });
    expect(response.status(), JSON.stringify(headers)).toBe(500);
    const profile = await rest("rpc/own_profile", user.token, {});
    expect(profile.ok).toBe(true);
    expect(await profile.json()).toEqual([]);
  }
  const allowed = await page.request.post(action.url(), {
    data: body!,
    headers: { ...actionHeaders, origin: new URL(action.url()).origin },
    maxRedirects: 0,
  });
  expect([200, 303]).toContain(allowed.status());
  const profile = await rest("rpc/own_profile", user.token, {});
  expect(profile.ok).toBe(true);
  expect(await profile.json()).toMatchObject([
    { display_name: "Origin regression fixture" },
  ]);
});

async function accessible(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(
    (await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id),
  ).toEqual([]);
}
test("real mail OTP, resend, profile creation and editing, logout and session replay", async ({
  page,
  context,
  request,
}) => {
  const email = synthetic("browser");
  const username = "user_" + email.split("-")[2];
  await page.goto("/student/profile");
  await expect(page).toHaveURL("/sign-in");
  await page.getByLabel("Institutional email").fill("unverified@other.example");
  await page.getByRole("button", { name: "Send code" }).click();
  await expect(page.locator("form").getByRole("alert")).toContainText(
    "@sitpune.edu.in",
  );
  await page.getByLabel("Institutional email").fill(email);
  await page.getByRole("button", { name: "Send code" }).click();
  const input = page.getByLabel("Verification code");
  await expect(input).toBeVisible();
  const first = await inbox(email);
  await input.fill(first === "111111" ? "222222" : "111111");
  await page.getByRole("button", { name: "Verify code" }).click();
  await expect(page.locator("form").getByRole("alert")).toContainText(
    "Incorrect or expired",
  );
  await page.getByRole("button", { name: "Resend code" }).click();
  await expect(page.locator("form").getByRole("alert")).toContainText("Wait");
  await accessible(page);
  await expect(async () => {
    await page.getByRole("button", { name: "Resend code" }).click();
    await expect(page.getByRole("status")).toContainText("Code sent", {
      timeout: 1000,
    });
  }).toPass({ timeout: 25000, intervals: [10500, 2500] });
  await input.fill(await inbox(email, first));
  await page.getByRole("button", { name: "Verify code" }).click();
  await expect(page).toHaveURL("/student/profile", { timeout: 15000 });
  const cookie = (await context.cookies()).find(
    (c) => c.name === "tpc-session",
  )!;
  expect(cookie.httpOnly).toBe(true);
  expect(cookie.sameSite).toBe("Lax");
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
  await expect(
    page.getByRole("heading", { name: "Create your profile" }),
  ).toBeVisible();
  await accessible(page);
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Display name").fill("Synthetic User");
  await page.getByLabel("Biography").fill("Private " + username);
  await page.getByLabel("Photography interests").fill("Portrait");
  await page.getByLabel("Instagram handle").fill("@synthetic");
  await page
    .getByLabel("Social or portfolio URL")
    .fill("https://example.org/portfolio");
  await page.getByRole("button", { name: "Create profile" }).click();
  await expect(page).toHaveURL("/student", { timeout: 10000 });
  await page.goto("/admin/members");
  await expect(page).toHaveURL("/student");
  await page.getByRole("button", { name: "Account" }).click();
  await expect(page.getByRole("link", { name: "Committee admin" })).toHaveCount(
    0,
  );
  await page.getByText("My profile", { exact: true }).click();
  await expect(page).toHaveURL("/student/profile");
  await page.getByRole("link", { name: "Edit profile and picture" }).click();
  await expect(page).toHaveURL("/student/profile/edit");
  await expect(page.getByLabel("Biography")).toHaveValue("Private " + username);
  await page.getByLabel("Display name").fill("Edited Synthetic");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.locator("main form").getByRole("status")).toHaveText("Profile saved.");
  const response = await page.reload();
  expect(response?.headers()["cache-control"]).toMatch(/private.*no-store/);
  await expect(page.getByLabel("Display name")).toHaveValue("Edited Synthetic");
  await expect(page.getByLabel("Instagram handle")).toHaveValue("synthetic");
  const profileUrl = "/people/" + username;
  const privateView = await request.get(profileUrl);
  expect(privateView.status()).toBe(404);
  await page.getByLabel("Who can see your profile?").selectOption("public");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.locator("main form")).toHaveAttribute("aria-busy", "false");
  await expect(page.locator("main form").getByRole("status")).toHaveText("Profile saved.");
  const publicView = await request.get(profileUrl);
  expect(publicView.status()).toBe(200);
  expect(publicView.headers()["cache-control"]).toMatch(/private.*no-store/);
  const published = await publicView.text();
  expect(published).toContain("Edited Synthetic");
  expect(published).not.toContain(email);
  await page.getByLabel("Who can see your profile?").selectOption("private");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.locator("main form")).toHaveAttribute("aria-busy", "false");
  await expect(page.locator("main form").getByRole("status")).toHaveText("Profile saved.");
  const withdrawn = await request.get(profileUrl);
  expect(withdrawn.status()).toBe(404);
  expect(await withdrawn.text()).not.toContain("Private " + username);
  await page.getByRole("button", { name: "Account" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.locator("body")).not.toContainText(username);
  expect((await context.cookies()).some((c) => c.name === "tpc-session")).toBe(
    false,
  );
  const hidden = await page.request.get("/people/" + username);
  expect(await hidden.text()).not.toContain("Private " + username);
  await context.addCookies([cookie]);
  await page.goto("/student/profile");
  await expect(page).toHaveURL("/sign-in");
});
test("directory suspension and restoration block existing sessions without exposing directory data", async ({
  page,
  browser,
}) => {
  await page.goto("/admin/members");
  await expect(page).toHaveURL("/sign-in");
  const user = await identity();
  const context = await browser.newContext();
  try {
    await context.addCookies([
      { name: "tpc-session", value: user.token, url: "http://127.0.0.1:3100" },
    ]);
    const student = await context.newPage();
    await student.goto("http://127.0.0.1:3100/student/profile");
    await expect(student.getByLabel("Username")).toBeVisible();
    await asAdmin(page);
    const response = await page.goto("/admin/members");
    expect(response?.headers()["cache-control"]).toMatch(/private.*no-store/);
    const form = page.getByRole("form", { name: user.email });
    await form.getByLabel("Account status").selectOption("suspended");
    await form.getByRole("checkbox").check();
    await form.getByRole("button").click();
    await expect(form.getByLabel("Account status")).toHaveValue("suspended");
    await expect(form.getByRole("checkbox")).not.toBeChecked();
    await student.reload();
    await expect(student).toHaveURL(/\/sign-in$/);
    await form.getByLabel("Account status").selectOption("active");
    await form.getByRole("checkbox").check();
    await form.getByRole("button").click();
    await expect(form.getByRole("checkbox")).not.toBeChecked();
    await expect(form.getByLabel("Account status")).toHaveValue("active");
    expect(await (await rest("members", user.token)).json()).toEqual([]);
    const anonymous = await browser.newContext();
    try {
      for (const path of ["/admin/members", "/admin/members?_rsc=check", "/"]) {
        const result = await anonymous.request.get(
          "http://127.0.0.1:3100" + path,
          { headers: path.includes("?") ? { RSC: "1" } : {} },
        );
        expect(await result.text()).not.toContain(user.email);
      }
    } finally {
      await anonymous.close();
    }
  } finally {
    await context.close();
  }
});
