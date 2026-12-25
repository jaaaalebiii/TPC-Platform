import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdir } from "node:fs/promises";

test("Explore keeps public gallery filtering and editorial layout responsive", async ({
  page,
}, testInfo) => {
  for (const viewport of [
    { width: 375, height: 812 },
    { width: 768, height: 1024 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto("/explore");
    await expect(page.getByRole("heading", { level: 1, name: "Explore" })).toBeVisible();
    await expect(page.getByRole("group", { name: "Filter photos" })).toBeVisible();
    await expect(page.getByRole("link", { name: "All", exact: true })).toHaveAttribute(
      "aria-current",
      "true",
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    ).toBe(true);
    const photographs = page.locator("[data-count] figure .photo-image img");
    expect(await photographs.count()).toBeGreaterThanOrEqual(4);
    for (const image of await photographs.all()) {
      await image.scrollIntoViewIfNeeded();
      await image.evaluate((element: HTMLImageElement) => element.decode());
      expect(
        await image.evaluate((element: HTMLImageElement) => element.naturalWidth),
      ).toBeGreaterThan(0);
      expect(await image.getAttribute("src")).toMatch(/^\/media\//);
    }
    expect(await page.locator('img[src*="/_next/image"]').count()).toBe(0);

    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map(({ id }) => id)).toEqual([]);
    await page.screenshot({
      path: testInfo.outputPath(`explore-${viewport.width}.png`),
      fullPage: true,
    });
  }

  await page.getByRole("link", { name: "street", exact: true }).click();
  await expect(page).toHaveURL(/\/explore\?category=street$/);
  const streetCards = page.locator("[data-count] figure");
  await expect.poll(() => streetCards.count()).toBeGreaterThanOrEqual(2);
  await expect(
    page.getByRole("link", { name: "street", exact: true }),
  ).toHaveAttribute("aria-current", "true");
  await expect(page.getByRole("link", { name: "Crossing Lines" }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Last Bus Home" }).first()).toBeVisible();
  const streetTitles = await streetCards.locator("figcaption > a").allTextContents();
  expect([...new Set(streetTitles)].sort()).toEqual(["Crossing Lines", "Last Bus Home"].sort());
  expect((await streetCards.locator("figcaption small").allTextContents()).every((value) => value.toLowerCase().includes("street"))).toBe(true);

  await page.getByRole("link", { name: "wildlife", exact: true }).click();
  await expect(page.locator("[data-count] figure")).toHaveCount(0);
  await expect(page.getByRole("status")).toContainText(
    "No public wildlife photographs yet.",
  );
  await mkdir("test-results/m8-phase6c", { recursive: true });
  await page.screenshot({ path: "test-results/m8-phase6c/public-empty-1440.png", fullPage: true });
  await page.getByRole("link", { name: "See all public photographs" }).click();
  await expect(page).toHaveURL("/explore");

  await page.emulateMedia({ reducedMotion: "reduce" });
  const reducedMotion = await page
    .getByRole("link", { name: "street", exact: true })
    .evaluate((element) => getComputedStyle(element).transitionDuration);
  expect(reducedMotion).toBe("0s");
});

test("Explore presents photograph titles and attribution without engagement totals", async ({
  page,
}) => {
  await page.goto("/explore");
  const firstCard = page.locator("[data-count] figure").first();
  await expect(firstCard.locator("figcaption > a")).toBeVisible();
  const metadata = firstCard.locator("figcaption small");
  await expect(metadata).toBeVisible();
  expect((await metadata.innerText()).trim()).not.toBe("");
  expect(await metadata.innerText()).not.toMatch(/\blikes\b|\b\d+\s+photos?\b/i);
});

test("photo viewer keeps authorized media, supports keyboard and closes cleanly", async ({
  page,
}) => {
  await page.goto("/explore?category=portrait");
  const entry = page.locator("[data-count] figure figcaption > a").first();
  await entry.scrollIntoViewIfNeeded();
  const selectedTitle = (await entry.innerText()).trim();
  const galleryScroll = await page.evaluate(() => window.scrollY);
  await entry.click();
  await expect(page).toHaveURL(/\/photos\/[0-9a-f-]+$/i);
  await expect(page.getByRole("heading", { name: selectedTitle })).toBeVisible();
  const image = page.locator('section[aria-label="Photograph viewer"] .photo-image img');
  await image.evaluate((element: HTMLImageElement) => element.decode());
  const firstPhotoSize = await image.evaluate((element: HTMLImageElement) => ({ width: element.naturalWidth, height: element.naturalHeight }));
  expect(firstPhotoSize.width).toBeGreaterThan(0);
  const orientation = firstPhotoSize.width === firstPhotoSize.height ? "square" : firstPhotoSize.height > firstPhotoSize.width ? "portrait" : "landscape";
  await expect(page.locator('[aria-label="Photograph viewer"] [data-orientation]')).toHaveAttribute("data-orientation", orientation);
  expect(await image.getAttribute("src")).toMatch(/^\/media\//);
  expect(await image.evaluate((element: HTMLImageElement) => getComputedStyle(element).objectFit)).toBe("contain");
  expect(await page.locator('img[src*="/_next/image"]').count()).toBe(0);
  await expect(page.getByRole("heading", { name: "Conversation" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Back to photographs" })).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(({ id }) => id)).toEqual([]);
  await mkdir("test-results/m8-phase6c", { recursive: true });
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 768, height: 1024 },
    { width: 375, height: 812 },
  ]) {
    await page.setViewportSize(viewport);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    ).toBe(true);
    const imageFrame = await page
      .locator('section[aria-label="Photograph viewer"] .photo-image')
      .boundingBox();
    expect(imageFrame).not.toBeNull();
    expect(imageFrame!.width).toBeGreaterThan(0);
    expect(imageFrame!.height).toBeLessThanOrEqual(
      viewport.width >= 901 ? 520 : viewport.width > 600 ? 500 : 370,
    );
    await page.screenshot({
      path: `test-results/m8-photo-detail/into-the-wind-${viewport.width}.png`,
      fullPage: true,
    });
  }
  await page.getByRole("button", { name: "Back to photographs" }).click();
  await expect(page).toHaveURL("/explore?category=portrait");
  await expect.poll(async () => Math.abs((await page.evaluate(() => window.scrollY)) - galleryScroll)).toBeLessThanOrEqual(5);
  await page.goForward();
  await expect(page).toHaveURL(/\/photos\/[0-9a-f-]+$/i);
  await page.goBack();
  await expect(page).toHaveURL("/explore?category=portrait");
  await page.goto("/explore");
  const galleryCard = page.locator("figure:has(.photo-image)").first();
  const galleryTitle = galleryCard.locator("figcaption").getByRole("link").first();
  const title = await galleryTitle.innerText();
  await galleryTitle.click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  const selectedPhoto = page.locator('section[aria-label="Photograph viewer"] .photo-image img');
  await selectedPhoto.evaluate((element: HTMLImageElement) => element.decode());
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 768, height: 1024 },
    { width: 375, height: 812 },
  ]) {
    await page.setViewportSize(viewport);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: `test-results/m8-photo-detail/gallery-selection-${viewport.width}.png`, fullPage: true });
  }
  await page.getByRole("button", { name: "Back to photographs" }).click();
  await expect(page).toHaveURL("/explore");
  const directLink = await page.locator("figure:has(.photo-image)").first().locator("figcaption").getByRole("link").first().getAttribute("href");
  expect(directLink).toMatch(/^\/photos\//);
  await page.goto(directLink!);
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await page.getByRole("button", { name: "Back to photographs" }).click();
  await expect(page).toHaveURL("/explore");
});

test("unavailable gallery and viewer photographs expose a usable retry", async ({
  page,
}) => {
  let requests = 0;
  await page.route("**/media/**", async (route) => {
    requests++;
    return route.fulfill({ status: 503, body: "Synthetic test outage" });
  });
  await page.goto("/explore");
  const cardFailure = page.getByRole("alert").filter({
    hasText: "Could not load this photograph.",
  }).first();
  await expect(cardFailure).toBeVisible();
  await cardFailure.getByRole("button", { name: "Retry" }).click();
  await expect.poll(() => requests).toBeGreaterThan(4);

  const photoLink = page.locator("[data-count] figure figcaption > a").first();
  await expect(photoLink).toBeVisible();
  await photoLink.click();
  await expect(page).toHaveURL(/\/photos\/[0-9a-f-]+$/i);
  const viewerFailure = page
    .locator('section[aria-label="Photograph viewer"]')
    .getByRole("alert");
  await expect(viewerFailure).toBeVisible();
  await mkdir("test-results/m8-phase6c", { recursive: true });
  await page.screenshot({ path: "test-results/m8-phase6c/public-viewer-error-1440.png", fullPage: true });
  await expect(viewerFailure).toContainText("This photograph could not be loaded.");
  await viewerFailure.getByRole("button", { name: "Retry photograph" }).click();
  await expect.poll(() => requests).toBeGreaterThan(5);
});
