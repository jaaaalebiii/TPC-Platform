import { expect, test, type BrowserContext } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { mkdir, readFile } from "node:fs/promises";
import sharp from "sharp";
import { identity, rest } from "../scripts/synthetic.mjs";
import { database } from "../scripts/db.mjs";
import { asAdmin } from "./session";

const base = "http://127.0.0.1:3100";
test.use({ timezoneId: "America/Los_Angeles" });
async function participant(label: string) {
  const account = await identity();
  const username = "m4_" + account.id.slice(0, 8);
  expect(
    (
      await rest("profiles", account.token, {
        username,
        visibility: "public",
        display_name: label,
      })
    ).ok,
  ).toBe(true);
  return { ...account, username, label };
}
async function login(context: BrowserContext, token: string) {
  await context.addCookies([{ name: "tpc-session", value: token, url: base }]);
}
const ist = (milliseconds: number) =>
  new Date(milliseconds + 330 * 60_000).toISOString().slice(0, 16);

test("private submission recovery, independent judging and consent-controlled results", async ({
  page,
  browser,
  request,
}) => {
  test.setTimeout(120000);
  const [entrant, judgeA, judgeB] = await Promise.all([
    participant("Synthetic M4 photographer"),
    participant("Synthetic faculty Alpha"),
    participant("Synthetic faculty Beta"),
  ]);
  await asAdmin(page);
  await page.goto("/admin/contests");
  await page.getByText("Create a competition", { exact: true }).click();
  const name = "Synthetic contest " + randomUUID().slice(0, 8);
  await page.getByLabel("Contest name").fill(name);
  await page.getByLabel("Theme").fill("Reflected light");
  await page.getByLabel("Rules").fill("Submit original synthetic photographs.");
  const opens = ist(Date.now() + 3600000), closes = ist(Date.now() + 7200000);
  await page.getByLabel("Opens (IST)").fill(opens);
  await page.getByLabel("Closes (IST)").fill(closes);
  await page.getByLabel("Entries per participant").fill("2");
  await expect(page.getByLabel("Use blind judging")).toBeChecked();
  await page.getByRole("button", { name: "Create draft" }).click();
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
  const contest = page.url().split("/").at(-1)!;
  await page.getByText("Edit contest settings", { exact: true }).click();
  await expect(page.getByLabel("Opens (IST)")).toHaveValue(opens);
  expect((await request.get(base + "/contests/" + contest)).status()).toBe(404);
  for (const judge of [judgeA, judgeB]) {
    await page.getByLabel("Verified member username").fill(judge.username);
    await page.getByRole("button", { name: "Add to contest" }).click();
    await expect(
      page.getByRole("button", {
        name: "Remove " + judge.username,
        exact: true,
      }),
    ).toBeVisible();
  }
  await page.getByRole("button", { name: "Schedule competition" }).click();
  await expect(page.locator('[data-stage="scheduled"]')).toBeVisible();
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
      await discoveryPage.goto("/contests");
      await expect(discoveryPage.getByRole("heading", { level: 1, name: "Contests" })).toBeVisible();
      await expect(discoveryPage.getByRole("link", { name, exact: true })).toBeVisible();
      await expect(discoveryPage.locator('[data-contest-layout="exhibition"]')).toBeVisible();
      await expect(discoveryPage.locator('[data-contest-layout="catalogue"]')).toBeVisible();
      expect(await discoveryPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await discoveryPage.screenshot({ path: `test-results/m8-phase6-after/contest-discovery-${viewport.width}.png`, fullPage: true });
    }
    expect((await new AxeBuilder({ page: discoveryPage }).analyze()).violations.map(({ id }) => id)).toEqual([]);
    for (const viewport of [
      { width: 375, height: 812 },
      { width: 768, height: 1024 },
      { width: 1440, height: 900 },
    ]) {
      await discoveryPage.setViewportSize(viewport);
      await discoveryPage.goto(`/contests/${contest}`);
      await expect(discoveryPage.getByRole("heading", { level: 1, name })).toBeVisible();
      await expect(discoveryPage.locator('[data-stage="scheduled"]')).toBeVisible();
      expect(await discoveryPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await discoveryPage.screenshot({ path: `test-results/m8-phase6-after/contest-detail-${viewport.width}.png`, fullPage: true });
    }
    expect((await new AxeBuilder({ page: discoveryPage }).analyze()).violations.map(({ id }) => id)).toEqual([]);
  } finally {
    await discoveryContext.close();
  }

  const db = database(true);
  await db.connect();
  const student = await browser.newContext();
  const firstJudge = await browser.newContext();
  const otherJudge = await browser.newContext();
  try {
    await db.query(
      "update competition.contests set opens=clock_timestamp()-interval '1 minute' where id=$1",
      [contest],
    );
    await login(student, entrant.token);
    const studentPage = await student.newPage();
    await studentPage.goto(base + "/student/contests/" + contest);
    const jpeg = await sharp({
      create: { width: 128, height: 96, channels: 3, background: "#cc6724" },
    })
      .withExif({
        IFD0: { Artist: entrant.label },
        IFD3: {
          GPSLatitudeRef: "N",
          GPSLatitude: "1/1 1/1 1/1",
          GPSLongitudeRef: "E",
          GPSLongitude: "2/1 1/1 1/1",
        },
      })
      .jpeg()
      .toBuffer();
    const png = await sharp({
      create: { width: 128, height: 96, channels: 3, background: "#255ca8" },
    })
      .png()
      .toBuffer();
    async function select(caption: string, buffer: Buffer, extension: string) {
      await studentPage.getByLabel("Entry caption").fill(caption);
      await studentPage.getByLabel(/Show this photograph/).check();
      await studentPage.getByLabel("Contest photograph").setInputFiles({
        name: "synthetic-identifying-filename." + extension,
        mimeType: extension === "jpg" ? "image/jpeg" : "image/png",
        buffer,
      });
      await expect(
        studentPage.getByRole("img", { name: "Submission preview" }),
      ).toBeVisible();
    }
    await select("Private entrant caption", jpeg, "jpg");
    await studentPage.route(
      "**/api/contests/upload/**",
      async (route) => {
        const sent = await student.request.put(route.request().url(), {
          headers: { origin: base },
          data: jpeg,
        });
        expect(sent.status()).toBe(200);
        await route.abort();
      },
      { times: 1 },
    );
    await studentPage
      .getByRole("button", { name: "Upload submission" })
      .click();
    await expect(
      studentPage.getByRole("alert").filter({ hasText: "Upload interrupted" }),
    ).toBeVisible();
    await studentPage.reload();
    await expect(
      studentPage.getByText(/^Submission received\. Receipt/),
    ).toBeVisible();
    const rows = (
      await db.query(
        "select e.id,f.lease from competition.entries e join competition.files f on f.id=e.ready_file where e.contest=$1",
        [contest],
      )
    ).rows;
    expect(rows).toHaveLength(1);
    const first = rows[0]!;
    expect(
      await readFile(".tpc/objects-test/" + first.lease + ".original.bin"),
    ).toEqual(jpeg);
    expect(
      (await request.get(base + "/contest-media/mine/" + first.id)).status(),
    ).toBe(404);
    expect(
      (
        await student.request.get(base + "/contest-media/original/" + first.id)
      ).status(),
    ).toBe(404);

    await select("Another private caption", png, "png");
    await studentPage
      .getByRole("button", { name: "Upload submission" })
      .click();
    await expect(
      studentPage.getByRole("heading", { name: "Another private caption" }),
    ).toBeVisible();
    await db.query(
      "update competition.contests set closes=clock_timestamp()-interval '1 second' where id=$1",
      [contest],
    );
    await page.reload();
    await page.getByRole("button", { name: "Start judging" }).click();
    await expect(page.locator('[data-stage="judging"]')).toBeVisible();
    await page.getByRole("button", { name: "Approve result snapshot" }).click();
    await expect(
      page
        .getByRole("alert")
        .filter({ hasText: "Complete every required scorecard" }),
    ).toBeVisible();
    await login(firstJudge, judgeA.token);
    await login(otherJudge, judgeB.token);
    const judgePage = await firstJudge.newPage();
    const secondPage = await otherJudge.newPage();
    await Promise.all([
      judgePage.goto(base + "/student/contests/" + contest),
      secondPage.goto(base + "/student/contests/" + contest),
    ]);
    await expect(
      judgePage.getByText("Blind judging is enabled.", { exact: false }),
    ).toBeVisible();
    const judgeRegion = judgePage.getByRole("region", {
      name: "Assigned judging",
    });
    await expect(judgeRegion).not.toContainText(entrant.label);
    await expect(judgeRegion).not.toContainText("Private entrant caption");
    const protectedPath = "/contest-media/judge/" + first.id;
    expect((await request.get(base + protectedPath)).status()).toBe(404);
    expect((await student.request.get(base + protectedPath)).status()).toBe(
      404,
    );
    const image = await firstJudge.request.get(base + protectedPath);
    expect(image.status()).toBe(200);
    expect(image.headers()["cache-control"]).toMatch(/private.*no-store/);
    expect(image.headers()["content-disposition"]).toBeUndefined();
    const metadata = await sharp(await image.body()).metadata();
    expect(metadata.exif).toBeUndefined();
    expect(metadata.xmp).toBeUndefined();
    expect(
      (
        await firstJudge.request.get(
          base +
            "/_next/image?url=" +
            encodeURIComponent(protectedPath) +
            "&w=384&q=75",
        )
      ).status(),
    ).toBe(404);
    await judgePage
      .getByRole("button", { name: "Full-screen photograph" })
      .click();
    const dialog = judgePage.getByRole("dialog", {
      name: "Full-screen judging photograph",
    });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Zoom in" }).click();
    await expect(dialog.getByRole("status")).toContainText("150%");
    await dialog.getByRole("button", { name: "Zoom in" }).press("ArrowRight");
    await expect(dialog.getByRole("status")).toContainText("Entry 2 of 2");
    await judgePage.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
    await judgePage.getByRole("button", { name: "Previous entry" }).click();
    const accessibility = await new AxeBuilder({ page: judgePage }).analyze();
    expect(
      accessibility.violations.map(({ id, nodes }) => [
        id,
        nodes.map((node) => node.target),
      ]),
    ).toEqual([]);
    async function judgeBoth(target: typeof judgePage, score: number) {
      await target.getByLabel(/Visual impact/).fill(String(score));
      await target
        .getByLabel("Private notes")
        .fill("Synthetic private judge note");
      await target.getByLabel("Shortlist entry").check();
      await target.getByRole("button", { name: "Save scores" }).click();
      await expect(
        target.getByText("Scorecard saved.", { exact: true }),
      ).toBeVisible();
      await target.getByRole("button", { name: "Next entry" }).click();
      await target.getByLabel(/Visual impact/).fill(String(score - 3));
      await target.getByRole("button", { name: "Save scores" }).click();
      await expect(
        target.getByText("Scorecard saved.", { exact: true }),
      ).toBeVisible();
    }
    await judgeBoth(judgePage, 9);
    await expect(secondPage.getByLabel("Private notes")).toHaveValue("");
    await judgeBoth(secondPage, 7);
    await page.reload();
    await page.getByRole("button", { name: "Approve result snapshot" }).click();
    await expect(page.locator('[data-stage="approved"]')).toBeVisible();
    const publicPage = await browser.newPage();
    try {
      await publicPage.goto(base + "/contests/" + contest);
      await expect(
        publicPage.getByRole("heading", { name: "Results", exact: true }),
      ).toHaveCount(0);
      page.once("dialog", (dialog) => dialog.accept());
      await page.getByRole("button", { name: "Publish results" }).click();
      await expect(page.locator('[data-stage="published"]')).toBeVisible();
      await publicPage.reload();
      await expect(
        publicPage.getByRole("heading", { name: "Winner", exact: true }),
      ).toBeVisible();
      const galleryImage = publicPage.locator('[data-image-state]').first();
      await galleryImage.scrollIntoViewIfNeeded();
      await expect(galleryImage).toHaveAttribute("data-image-state", "ready");
      const failureContext = await browser.newContext();
      const failurePage = await failureContext.newPage();
      try {
        let interceptedUnavailableImage = false;
        let allowRetry = false;
        await failurePage.route("**/contest-media/gallery/*", async (route) => {
          if (!interceptedUnavailableImage) {
            interceptedUnavailableImage = true;
            await route.abort("failed");
            return;
          }
          allowRetry = true;
          await route.continue();
        });
        await failurePage.goto(base + "/contests/" + contest);
        const galleryImages = failurePage.locator('[data-image-state]');
        await galleryImages.first().scrollIntoViewIfNeeded();
        const failedImage = galleryImages.filter({ has: failurePage.getByText("PHOTOGRAPH UNAVAILABLE") }).first();
        await expect(interceptedUnavailableImage).toBe(true);
        await expect(failedImage).toHaveAttribute("data-image-state", "failed");
        await expect(failedImage.getByText("PHOTOGRAPH UNAVAILABLE")).toBeVisible();
        await failedImage.getByRole("button", { name: "Retry photograph" }).click();
        await expect(allowRetry).toBe(true);
        await expect(failurePage.locator('[data-image-state="ready"]').first()).toBeVisible();
      } finally {
        await failureContext.close();
      }
      expect(
        (await firstJudge.request.get(base + protectedPath)).status(),
      ).toBe(404);
      await studentPage.reload();
      const card = studentPage.getByRole("article").filter({
        has: studentPage.getByRole("heading", {
          name: "Private entrant caption",
          exact: true,
        }),
      });
      const publicMedia = base + "/contest-media/gallery/" + first.id;
      expect((await request.get(publicMedia)).status()).toBe(200);
      await card
        .getByRole("button", { name: "Withdraw gallery consent" })
        .click();
      await expect
        .poll(async () => (await request.get(publicMedia)).status())
        .toBe(404);
      await publicPage.reload();
      await expect(
        publicPage.getByText("Private entrant caption", { exact: true }),
      ).toHaveCount(0);
      await expect(
        publicPage.getByRole("heading", { name: "Winner", exact: true }),
      ).toBeVisible();
    } finally {
      await publicPage.close();
    }
  } finally {
    await db.end();
    await Promise.all([
      student.close(),
      firstJudge.close(),
      otherJudge.close(),
    ]);
  }
});
