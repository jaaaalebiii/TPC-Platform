import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { asAdmin } from "./session";
import { identity, rest } from "../scripts/synthetic.mjs";

test("committee can publish and retract an announcement on the public homepage", async ({
  page,
  request,
}) => {
  await asAdmin(page);
  await page.goto("/admin/announcements");
  const title = "Synthetic announcement " + randomUUID();
  const form = page
    .locator("form")
    .filter({ has: page.getByRole("button", { name: "Create announcement" }) });
  await form.getByLabel("Title").fill(title);
  await form
    .getByLabel("Announcement", { exact: true })
    .fill("Synthetic homepage copy");
  await form
    .getByLabel("Publish at (IST)")
    .fill(new Date(Date.now() - 120000 + 330 * 60_000).toISOString().slice(0, 16));
  await form.getByRole("button", { name: "Create announcement" }).click();
  const item = page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name: title, exact: true }) });
  let itemFound = false;
  for (let pageNumber = 0; pageNumber <= 10000; pageNumber++) {
    await page.goto(`/admin/announcements?page=${pageNumber}`);
    if (await item.count()) {
      itemFound = true;
      break;
    }
    if (!(await page.getByRole("link", { name: "Next page" }).count())) break;
  }
  expect(itemFound, "new announcement remains reachable through admin pagination").toBe(true);
  await expect(item).toBeVisible();
  await expect(item.getByLabel("Publish at (IST)")).toHaveValue(/T\d{2}:\d{2}$/);
  expect(await (await request.get("/")).text()).toContain(title);
  await item.getByRole("button", { name: "Retract", exact: true }).click();
  await expect(item.getByText("Retracted", { exact: true })).toBeVisible();
  expect(await (await request.get("/")).text()).not.toContain(title);
});

test("creator consent, moderation and public media visibility", async ({
  page,
  request,
  browser,
}) => {
  const creator = await identity();
  expect(
    (
      await rest("profiles", creator.token, {
        username: "m5_" + creator.id.slice(0, 8),
        display_name: "Synthetic editorial creator",
        visibility: "private",
      })
    ).ok,
  ).toBe(true);
  await page.context().addCookies([
    {
      name: "tpc-session",
      value: creator.token,
      url: "http://127.0.0.1:3100",
    },
  ]);
  await page.goto("/student/upload");
  const caption = "Synthetic editorial " + randomUUID();
  await page
    .getByLabel("Photographs")
    .setInputFiles("test-fixtures/photos/crossing.webp");
  await page.getByLabel("Caption").fill(caption);
  await page.getByRole("radio", { name: "Public" }).check();
  await page.getByRole("button", { name: "Publish photographs" }).click();
  await expect(
    page.getByRole("heading", { name: caption, exact: true }),
  ).toBeVisible();
  const path = new URL(page.url()).pathname;
  const id = path.split("/").at(-1)!;
  const media = await page.locator(".photo-image img").getAttribute("src");
  expect(media).toBeTruthy();
  await page.getByTestId("photo-settings").locator("summary").first().click();
  const adminContext = await browser.newContext();
  adminContext.setDefaultTimeout(10000);
  const admin = await adminContext.newPage();
  const reporter = await identity();
  const reporterContext = await browser.newContext();
  reporterContext.setDefaultTimeout(10000);
  await reporterContext.addCookies([
    {
      name: "tpc-session",
      value: reporter.token,
      url: "http://127.0.0.1:3100",
    },
  ]);
  const reporterPage = await reporterContext.newPage();
  const anonymous = await browser.newContext();
  anonymous.setDefaultTimeout(10000);
  const publicPage = await anonymous.newPage();
  try {
    await asAdmin(admin);
    await page
      .getByRole("button", { name: "Allow editorial features" })
      .click();
    await expect(
      page
        .locator("form")
        .filter({
          has: page.getByRole("button", { name: "Allow editorial features" }),
        })
        .getByRole("status"),
    ).toBeVisible();
    await admin.goto("http://127.0.0.1:3100/admin/features");
    await admin.getByLabel(/Photograph ID/).fill(id);
    await admin.getByRole("button", { name: "Save selection" }).click();
    await expect(
      admin
        .getByRole("link")
        .filter({ hasText: /featured/ })
        .and(admin.locator(`a[href="${path}"]`)),
    ).toBeVisible();
    await publicPage.goto("http://127.0.0.1:3100/");
    await expect(
      publicPage.getByRole("link", { name: caption, exact: true }).first(),
    ).toBeVisible();
    await expect(
      publicPage.getByText("Synthetic editorial creator", { exact: true }),
    ).toHaveCount(0);
    await page
      .getByRole("button", { name: "Withdraw feature consent" })
      .click();
    await expect(
      page
        .locator("form")
        .filter({
          has: page.getByRole("button", { name: "Withdraw feature consent" }),
        })
        .getByRole("status"),
    ).toBeVisible();
    await publicPage.reload();
    await expect(
      publicPage.getByRole("link", { name: caption, exact: true }).first(),
    ).toBeVisible();
    expect((await request.get(path)).status()).toBe(200);
    const commentText = "Synthetic comment " + randomUUID();
    await page.getByLabel("Add a comment").fill(commentText);
    await page.getByRole("button", { name: "Post comment" }).click();
    await expect(page.getByText(commentText, { exact: true })).toBeVisible();
    expect(await (await request.get(path)).text()).toContain(commentText);
    await reporterPage.goto("http://127.0.0.1:3100" + path);
    const comment = reporterPage
      .getByRole("article")
      .filter({ hasText: commentText })
      .last();
    const commentReason = "Synthetic comment moderation " + randomUUID();
    await comment.getByText("Report comment", { exact: true }).click();
    await comment.getByLabel("Reason", { exact: true }).fill(commentReason);
    await comment.getByRole("button", { name: "Send report" }).click();
    await expect(comment.getByRole("status")).toHaveText("Saved.");
    await admin.goto("http://127.0.0.1:3100/admin/moderation");
    const commentReport = admin
      .getByRole("article")
      .filter({ hasText: commentReason });
    const hideComment = commentReport
      .locator("form")
      .filter({ has: admin.getByRole("button", { name: "Hide content" }) });
    await hideComment
      .getByLabel("Decision reason")
      .fill("Synthetic comment hide");
    await hideComment.getByRole("button", { name: "Hide content" }).click();
    await expect
      .poll(async () =>
        (await (await request.get(path)).text()).includes(commentText),
      )
      .toBe(false);
    await reporterPage.goto("http://127.0.0.1:3100" + path);
    const reason = "Synthetic moderation " + randomUUID();
    await reporterPage.getByText("Report photograph", { exact: true }).click();
    await reporterPage.getByLabel("Reason", { exact: true }).fill(reason);
    await reporterPage.getByRole("button", { name: "Send report" }).click();
    await expect(
      reporterPage.getByRole("status").filter({ hasText: "Saved." }),
    ).toBeVisible();
    await admin.goto("http://127.0.0.1:3100/admin/moderation");
    const report = admin.getByRole("article").filter({ hasText: reason });
    const hide = report
      .locator("form")
      .filter({ has: admin.getByRole("button", { name: "Hide content" }) });
    await hide.getByLabel("Decision reason").fill("Synthetic hide decision");
    await hide.getByRole("button", { name: "Hide content" }).click();
    // Resolved reports move behind unresolved reports. Walk the actual queue
    // pagination rather than assuming a fixed amount of historical test data.
    let reportFound = false;
    for (let pageNumber = 0; pageNumber <= 10000; pageNumber++) {
      await admin.goto(`http://127.0.0.1:3100/admin/moderation?page=${pageNumber}`);
      if (await report.count()) {
        reportFound = true;
        break;
      }
      if (!(await admin.getByRole("link", { name: "Next page" }).count())) break;
    }
    expect(reportFound, "resolved report remains reachable through queue pagination").toBe(true);
    const adminToken = process.env.TPC_TEST_ACCESS;
    expect(adminToken, "E2E setup provides the isolated committee identity").toBeTruthy();
    let storedReport: { resolved: boolean; can_restore: boolean } | undefined;
    for (let pageNumber = 0; pageNumber <= 10000; pageNumber++) {
      const moderation = await rest("rpc/editorial_read", adminToken!, {
        scope: "admin",
        page: pageNumber,
      });
      expect(moderation.ok, "authorized committee can read the moderation queue").toBe(true);
      const queue = await moderation.json();
      storedReport = queue.reports.find((item: { reason: string }) => item.reason === reason);
      if (storedReport || queue.reports.length < 20) break;
    }
    expect(storedReport, "the report remains in the authorized moderation response").toBeTruthy();
    expect(storedReport).toMatchObject({ resolved: true, can_restore: true });
    await expect(
      report.getByRole("button", { name: "Restore content" }),
    ).toBeVisible();
    expect((await request.get(path)).status()).toBe(404);
    expect((await request.get(media!)).status()).toBe(404);
    await report
      .getByLabel("Decision reason")
      .fill("Synthetic restore decision");
    await report.getByRole("button", { name: "Restore content" }).click();
    await expect.poll(async () => (await request.get(path)).status()).toBe(200);
    expect((await request.get(media!)).status()).toBe(200);
  } finally {
    await rest("rpc/photo_delete", creator.token, { post: id });
    await adminContext.close();
    await reporterContext.close();
    await anonymous.close();
  }
});
