import { expect, test, type BrowserContext } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { identity, rest } from "../scripts/synthetic.mjs";
import { database } from "../scripts/db.mjs";
import { asAdmin } from "./session";

const base = "http://127.0.0.1:3100";
test.use({ timezoneId: "America/Los_Angeles" });
const ist = (ms: number) => new Date(ms + 330 * 60_000).toISOString().slice(0, 16);
async function student(label: string, context: BrowserContext) {
  const user = await identity();
  const username = "m6_" + user.id.slice(0, 8);
  expect(
    (
      await rest("profiles", user.token, {
        username,
        display_name: label,
        visibility: "private",
      })
    ).ok,
  ).toBe(true);
  await context.addCookies([
    { name: "tpc-session", value: user.token, url: base },
  ]);
  return { ...user, username };
}
test("event registration, waitlist promotion, attendance and private CSV", async ({
  page,
  browser,
  request,
}) => {
  test.setTimeout(120000);
  page.setDefaultTimeout(10000);
  await asAdmin(page);
  await page.goto("/admin/events");
  await page.getByText("Create an event", { exact: true }).click();
  const title = "Synthetic workshop " + randomUUID().slice(0, 8);
  await page.getByLabel("Event title").fill(title);
  await page
    .getByLabel("Description", { exact: true })
    .fill("Synthetic workshop description.");
  await page.getByLabel("Venue").fill("Synthetic campus lab");
  await page
    .getByLabel("Schedule", { exact: true })
    .fill("Introduction and camera practice");
  const now = Date.now();
  await page.getByLabel("Registration opens (IST)").fill(ist(now - 120000));
  await page.getByLabel("Registration deadline (IST)").fill(ist(now + 3600000));
  await page.getByLabel("Event starts (IST)").fill(ist(now + 7200000));
  await page.getByLabel("Event ends (IST)").fill(ist(now + 10800000));
  await page.getByLabel("Capacity").fill("1");
  await page.getByRole("button", { name: "Create draft" }).click();
  await expect(
    page.getByRole("heading", { name: title, level: 1 }),
  ).toBeVisible();
  const id = page.url().split("/").at(-1)!;
  await page.getByText("Edit event", { exact: true }).click();
  await expect(page.getByLabel("Event starts (IST)")).toHaveValue(ist(now + 7200000));
  expect((await request.get(base + "/events/" + id)).status()).toBe(404);
  await page.getByRole("button", { name: "Schedule event" }).click();
  await expect(page.locator('[data-stage="scheduled"]')).toBeVisible();
  expect((await request.get(base + "/events/" + id)).status()).toBe(200);
  expect(await (await request.get(base + "/")).text()).toContain(title);
  const discoveryContext = await browser.newContext();
  const discoveryPage = await discoveryContext.newPage();
  try {
    await mkdir("test-results/m8-phase6-after", { recursive: true });
    for (const viewport of [
      { width: 375, height: 812 },
      { width: 768, height: 1024 },
      { width: 1440, height: 900 },
    ]) {
      await discoveryPage.setViewportSize(viewport);
      await discoveryPage.goto("/events");
      await expect(discoveryPage.getByRole("heading", { level: 1, name: "Events" })).toBeVisible();
      await expect(discoveryPage.getByRole("link", { name: title, exact: true })).toBeVisible();
      await expect(discoveryPage.locator('[data-event-layout="calendar"]')).toBeVisible();
      await expect(discoveryPage.locator('[data-event-layout="calendar"] time[datetime]').first()).toBeVisible();
      expect(await discoveryPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await discoveryPage.screenshot({ path: `test-results/m8-phase6-after/event-discovery-${viewport.width}.png`, fullPage: true });
    }
    expect((await new AxeBuilder({ page: discoveryPage }).analyze()).violations.map(({ id }) => id)).toEqual([]);
    for (const viewport of [
      { width: 375, height: 812 },
      { width: 768, height: 1024 },
      { width: 1440, height: 900 },
    ]) {
      await discoveryPage.setViewportSize(viewport);
      await discoveryPage.goto(`/events/${id}`);
      await expect(discoveryPage.getByRole("heading", { level: 1, name: title })).toBeVisible();
      await expect(discoveryPage.getByRole("link", { name: "Student registration" })).toBeVisible();
      expect(await discoveryPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await discoveryPage.screenshot({ path: `test-results/m8-phase6-after/event-detail-${viewport.width}.png`, fullPage: true });
    }
    expect((await new AxeBuilder({ page: discoveryPage }).analyze()).violations.map(({ id }) => id)).toEqual([]);
  } finally {
    await discoveryContext.close();
  }
  const one = await browser.newContext();
  const two = await browser.newContext();
  one.setDefaultTimeout(10000);
  two.setDefaultTimeout(10000);
  const db = database(true);
  await db.connect();
  try {
    const [a, b] = await Promise.all([
      student("Synthetic M6 attendee A", one),
      student("Synthetic M6 attendee B", two),
    ]);
    const entrant = await one.newPage();
    const queued = await two.newPage();
    await entrant.goto(base + "/student/events/" + id);
    await entrant
      .getByRole("button", { name: "Register", exact: true })
      .click();
    await expect(
      entrant.getByRole("region", { name: "Your registration" }),
    ).toContainText("confirmed");
    await queued.goto(base + "/student/events/" + id);
    await queued.getByRole("button", { name: "Join waitlist" }).click();
    await expect(
      queued.getByRole("region", { name: "Your registration" }),
    ).toContainText("Waitlist position 1");
    const exportPath = base + "/api/events/" + id + "/attendees";
    expect((await request.get(exportPath)).status()).toBe(401);
    expect((await one.request.get(exportPath)).status()).toBe(403);
    const publicEvent = await (
      await request.get(base + "/events/" + id)
    ).text();
    expect(publicEvent).not.toContain(a.username);
    expect(publicEvent).not.toContain(b.username);
    await entrant.getByRole("button", { name: "Cancel registration" }).click();
    await expect(
      entrant.getByRole("region", { name: "Your registration" }),
    ).toContainText("cancelled");
    await queued.reload();
    await expect(
      queued.getByRole("region", { name: "Your registration" }),
    ).toContainText("confirmed");
    const exportResponse = await page.request.get(exportPath);
    expect(exportResponse.status()).toBe(200);
    expect(exportResponse.headers()["cache-control"]).toMatch(
      /private.*no-store/,
    );
    const csv = await exportResponse.text();
    expect(csv).toContain(a.username);
    expect(csv).toContain(b.username);
    expect(csv).not.toContain(a.email);
    expect(csv).not.toContain(b.email);
    expect(csv).toContain("registered_at_ist");
    await db.query(
      "update events.event set deadline=clock_timestamp()-interval '2 seconds',starts=clock_timestamp()-interval '1 second' where id=$1",
      [id],
    );
    await page.reload();
    const attendee = page.getByRole("article").filter({ hasText: b.username });
    await attendee
      .getByRole("combobox", { name: "Attendance", exact: true })
      .selectOption("present");
    await attendee.getByRole("button", { name: "Save attendance" }).click();
    await expect(attendee).toContainText("Attendance: present");
    await queued.reload();
    await expect(
      queued.getByRole("region", { name: "Your registration" }),
    ).toContainText("Attendance: present");
    await db.query(
      "update events.event set ends=clock_timestamp()-interval '1 millisecond' where id=$1",
      [id],
    );
    await page.reload();
    await page.getByRole("button", { name: "Archive event" }).click();
    await expect(page.locator('[data-stage="archived"]')).toBeVisible();
    expect((await request.get(base + "/events/" + id)).status()).toBe(404);
    await queued.goto(base + "/student/events");
    await expect(
      queued.getByRole("link", { name: title, exact: true }),
    ).toBeVisible();
  } finally {
    await db.end();
    await Promise.all([one.close(), two.close()]);
  }
});
