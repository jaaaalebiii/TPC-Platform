import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

function hero(page: import("@playwright/test").Page) {
  return page.locator("figure").first();
}

test("homepage public hero shows loading then a decoded authorized photograph", async ({
  page,
}) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let requests = 0;
  await page.route("**/media/**", async (route) => {
    requests++;
    await gate;
    await route.continue();
  });
  await page.goto("/", { waitUntil: "domcontentloaded" });

  await expect(
    page.getByRole("heading", { level: 1, name: /Every frame tells a story/ }),
  ).toBeVisible();
  const frame = hero(page);
  const image = frame.locator(".photo-image img");
  if (!(await image.count())) {
    await expect(frame).toContainText("No public photographs yet.");
    release();
    return;
  }
  await expect(frame.getByRole("status")).toBeVisible();
  await expect(image).toHaveAttribute("src", /^\/media\//);
  await expect(frame.locator("figcaption strong")).toBeVisible();
  expect(requests).toBeGreaterThan(0);

  release();
  await expect
    .poll(() =>
      image.evaluate(
        (element: HTMLImageElement) =>
          element.complete && element.naturalWidth > 0,
      ),
    )
    .toBe(true);
  await expect(frame.getByRole("status")).toHaveCount(0);
});

test("a late photo response cannot reopen a viewer after close navigation", async ({
  page,
}) => {
  await page.goto("/explore");
  const photoLink = page.locator("[data-count] figure figcaption > a").first();
  await expect(photoLink).toBeVisible();
  const href = await photoLink.getAttribute("href");
  expect(href).toMatch(/^\/photos\/[0-9a-f-]+$/i);

  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let requested = false;
  await page.route("**/media/**", async (route) => {
    requested = true;
    await gate;
    await route.continue();
  });
  await page.goto(href!, { waitUntil: "domcontentloaded" });
  await expect(
    page.locator('section[aria-label="Photograph viewer"]').getByRole("status"),
  ).toBeVisible();
  await expect.poll(() => requested).toBe(true);
  try {
    await page
      .getByRole("button", { name: "Back to photographs" })
      .click();
    await expect(page).toHaveURL("/explore");
  } finally {
    release();
  }
  await page.waitForLoadState("networkidle");
  await expect(page).toHaveURL("/explore");
  await expect(
    page.locator('section[aria-label="Photograph viewer"]'),
  ).toHaveCount(0);
});

test("homepage hero failure keeps its frame and recovers after repeated retry", async ({
  page,
}) => {
  const failedAttempts = new Set<string>();
  await page.route("**/media/**", (route) => {
    const url = new URL(route.request().url());
    if (!url.pathname.startsWith("/media/")) return route.continue();
    const retry = url.searchParams.get("retry") ?? "0";
    if (Number(retry) < 2) {
      failedAttempts.add(retry);
      return route.abort();
    }
    return route.continue();
  });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  if (!(await hero(page).locator(".photo-image").count())) {
    await expect(hero(page)).toContainText("No public photographs yet.");
    return;
  }
  const frame = hero(page).locator(".photo-image");
  const initialHeight = await frame.evaluate((element) => element.clientHeight);
  const failure = frame.getByRole("alert");
  await expect(failure).toContainText("Could not load this photograph.");

  await failure.getByRole("button", { name: "Retry" }).press("Enter");
  await expect(page).toHaveURL("/");
  await expect(frame.getByRole("alert")).toBeVisible();
  expect(await frame.evaluate((element) => element.clientHeight)).toBe(
    initialHeight,
  );
  await frame.getByRole("button", { name: "Retry" }).press("Enter");
  await expect(page).toHaveURL("/");
  await expect
    .poll(() =>
      frame
        .locator("img")
        .evaluate(
          (element: HTMLImageElement) =>
            element.complete && element.naturalWidth > 0,
        ),
    )
    .toBe(true);
  expect([...failedAttempts].sort()).toEqual(["0", "1"]);
  await expect(frame.getByRole("alert")).toHaveCount(0);
});

test("editorial homepage remains accessible and overflow-free at supported widths", async ({
  page,
}) => {
  for (const viewport of [
    { width: 375, height: 812 },
    { width: 768, height: 1024 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await expect(
      page.getByRole("heading", { level: 1, name: /Every frame tells a story/ }),
    ).toBeVisible();
    const exploreLinks = page.getByRole("link", { name: /Explore photographs/ });
    await expect(exploreLinks).toHaveCount(2);
    for (const link of await exploreLinks.all())
      await expect(link).toHaveAttribute("href", "/explore");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map(({ id }) => id)).toEqual([]);
  }
});

test("homepage photograph attribution and detail navigation use the same public post", async ({
  page,
}) => {
  await page.goto("/");
  const frame = hero(page);
  const photoLink = frame.locator('a:has(.photo-image img)').first();
  if (!(await photoLink.count())) {
    await expect(frame).toContainText("No public photographs yet.");
    expect(await frame.locator(".photo-image img").count()).toBe(0);
    return;
  }
  await expect(photoLink).toBeVisible();
  const href = await photoLink.getAttribute("href");
  expect(href).toMatch(/^\/photos\/[0-9a-f-]+$/i);
  const caption = (await frame.locator("figcaption strong").textContent())?.trim();
  expect(caption).toBeTruthy();
  await expect(photoLink.locator(".photo-image img")).toHaveAttribute(
    "src",
    /^\/media\//,
  );
  expect(await page.locator('img[src*="/_next/image"]').count()).toBe(0);
  // The lower portion of the image is intentionally overlapped by the
  // editorial caption; activate the exposed photograph area on narrow screens.
  await photoLink.click({ position: { x: 14, y: 14 } });
  await expect(page).toHaveURL(href!);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(caption!);
});

test("Explore gallery recovery retains frame size and authorized media route", async ({
  page,
}) => {
  await page.goto("/explore");
  const frame = page.locator("figure:has(.photo-image)").first().locator(".photo-image");
  await expect(frame.locator("img")).toBeVisible();
  const original = await frame.locator("img").getAttribute("src");
  expect(original).toMatch(/^\/media\/.+\/large$/);
  await page.route(
    (url) =>
      url.pathname.startsWith("/media/") && !url.searchParams.has("retry"),
    (route) => route.abort(),
  );
  await page.goto("/explore");
  await expect(
    page.getByRole("group", { name: "Filter photos" }),
  ).toBeVisible();
  await frame.scrollIntoViewIfNeeded();
  await expect(frame.getByRole("alert")).toContainText(
    "Could not load this photograph",
  );
  const height = await frame.evaluate((element) => element.clientHeight);
  await frame.getByRole("button", { name: "Retry" }).press("Enter");
  await expect(frame.locator("img")).toHaveAttribute(
    "src",
    original + "?retry=1",
  );
  await expect
    .poll(() =>
      frame
        .locator("img")
        .evaluate((image: HTMLImageElement) => image.naturalWidth),
    )
    .toBeGreaterThan(0);
  expect(await frame.evaluate((element) => element.clientHeight)).toBe(height);
});
