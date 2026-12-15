import { test, expect, type Page } from "@playwright/test";
const slides = [
  ["first-light", "First Light", "Mira Sen"],
  ["crossing", "Crossing Lines", "Dev Kale"],
  ["last-bus", "Last Bus Home", "Tara Roy"],
  ["wind", "Into the Wind", "Mira Sen"],
] as const;
async function checkSlide(page: Page, index: number) {
  const [slug, title, credit] = slides[index]!;
  const hero = page.locator(".hero");
  await expect(hero.locator("strong")).toHaveText(title);
  await expect(hero.locator("small")).toHaveText(credit + " · Synthetic");
  await expect(hero.locator(".count")).toHaveText("0" + (index + 1) + " / 04");
  const image = hero.locator("img:visible");
  await expect(image).toHaveAttribute(
    "src",
    new RegExp("/demo/" + slug + "\\.webp"),
  );
  expect(
    await image.evaluate(
      (img: HTMLImageElement) => img.complete && img.naturalWidth > 0,
    ),
  ).toBe(true);
}
test("delayed slide keeps the decoded frame and its credit until ready", async ({
  page,
}) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/demo/wind.webp", async (route) => {
    await gate;
    await route.continue();
  });
  await page.goto("/");
  await checkSlide(page, 0);
  await page.getByLabel("Previous photograph").press("Enter");
  await expect(page.locator(".hero [role=status]")).toBeVisible();
  await checkSlide(page, 0);
  release();
  await checkSlide(page, 3);
});
test("a late response cannot overwrite a newer selection", async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/demo/crossing.webp", async (route) => {
    await gate;
    await route.continue();
  });
  await page.goto("/");
  await checkSlide(page, 0);
  const next = page.getByLabel("Next photograph");
  await next.press("Enter");
  await expect(page.locator(".hero [role=status]")).toBeVisible();
  await next.press("Enter");
  await checkSlide(page, 2);
  release();
  await page.waitForLoadState("networkidle");
  await checkSlide(page, 2);
});
test("failed slides preserve the last frame through repeated failure and retry", async ({
  page,
}) => {
  let failures = 0;
  await page.route("**/demo/wind.webp*", (route) =>
    ++failures <= 2 ? route.abort() : route.continue(),
  );
  await page.goto("/");
  await checkSlide(page, 0);
  await page.getByLabel("Previous photograph").press("Enter");
  const hero = page.locator(".hero");
  for (let i = 0; i < 2; i++) {
    await expect(hero.getByRole("alert")).toContainText(
      "Could not load Into the Wind",
    );
    await checkSlide(page, 0);
    await hero.getByRole("button", { name: "Retry" }).press("Enter");
  }
  await checkSlide(page, 3);
  await expect(hero.getByRole("alert")).toHaveCount(0);
});
test("gallery recovery retains frame size", async ({ page }) => {
  const frame = page
    .locator("figure")
    .filter({ hasText: "Crossing Lines" })
    .locator(".print");
  await page.goto("/explore");
  await expect(frame.getByRole("img")).toBeVisible();
  const original = await frame.getByRole("img").getAttribute("src");
  expect(original).toMatch(/^\/media\/.+\/large$/);
  await page.route(
    (url) =>
      url.pathname.startsWith("/media/") && !url.searchParams.has("retry"),
    (route) => route.abort(),
  );
  await page.goto("/explore");
  // Wait for the URL-aware gallery to replace the static Suspense fallback.
  await expect(
    page.getByRole("group", { name: "Filter photos" }),
  ).toBeVisible();
  await frame.scrollIntoViewIfNeeded();
  await expect(frame.getByRole("alert")).toContainText(
    "Could not load this photograph",
  );
  const height = await frame.evaluate((el) => el.clientHeight);
  await frame.getByRole("button", { name: "Retry" }).press("Enter");
  await expect(frame.getByRole("img")).toBeVisible();
  await expect(frame.getByRole("img")).toHaveAttribute(
    "src",
    original + "?retry=1",
  );
  await expect(frame.getByRole("status")).toHaveCount(0);
  expect(
    await frame
      .locator("img")
      .evaluate((img: HTMLImageElement) => img.naturalWidth),
  ).toBeGreaterThan(0);
  expect(await frame.evaluate((el) => el.clientHeight)).toBe(height);
});

// Sample the composited backdrop with the glyphs hidden. Axe cannot resolve photos.
test("image-backed text retains contrast across the entire slideshow", async ({
  page,
}, info) => {
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  for (let i = 0; i < slides.length; i++) {
    await checkSlide(page, i);
    const selectors = [
      ".hero .tag",
      ".hero h1",
      ".hero h1 span",
      ".controls .count",
      ".count span",
      ".controls strong",
      ".controls small",
    ];
    const regions = await page.evaluate(
      (selectors) =>
        selectors.map((selector) => {
          const node = document.querySelector(selector)!;
          const { x, y, width, height } = node.getBoundingClientRect();
          return {
            selector,
            x,
            y,
            width,
            height,
            color: getComputedStyle(node).color,
          };
        }),
      selectors,
    );
    const screenshot = await page.screenshot({
      fullPage: true,
      style: selectors.join(",") + "{visibility:hidden!important}",
    });
    const ratios = await page.evaluate(
      async ({ regions, png }) => {
        const bitmap = await createImageBitmap(
          new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))], {
            type: "image/png",
          }),
        );
        const canvas = document.createElement("canvas");
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const ctx = canvas.getContext("2d")!;
        ctx.drawImage(bitmap, 0, 0);
        function lum(r: number, g: number, b: number) {
          function linear(n: number) {
            const c = n / 255;
            return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
          }
          return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
        }
        return regions.map(({ selector, x, y, width, height, color }) => {
          const rgb = color.match(/[0-9]+/g)!.map(Number);
          const data = ctx.getImageData(
            Math.ceil(x),
            Math.ceil(y),
            Math.floor(width) - 1,
            Math.floor(height) - 1,
          ).data;
          let max = 0;
          for (let j = 0; j < data.length; j += 4)
            max = Math.max(max, lum(data[j]!, data[j + 1]!, data[j + 2]!));
          return {
            selector,
            ratio: (lum(rgb[0]!, rgb[1]!, rgb[2]!) + 0.05) / (max + 0.05),
          };
        });
      },
      { regions, png: screenshot.toString("base64") },
    );
    for (const { selector, ratio } of ratios)
      expect
        .soft(ratio, selector + " " + i)
        .toBeGreaterThanOrEqual(selector.includes("h1") ? 3 : 4.5);
    console.log(
      info.project.name,
      slides[i]![0],
      "minimum normal / large contrast",
      ...[false, true].map((large) =>
        Math.min(
          ...ratios
            .filter((r) => r.selector.includes("h1") === large)
            .map((r) => r.ratio),
        ).toFixed(2),
      ),
    );
    await info.attach("contrast-" + i, {
      body: JSON.stringify(ratios),
      contentType: "application/json",
    });
    await page.getByLabel("Next photograph").press("Enter");
  }
  await checkSlide(page, 0);
});

test("a failed initial photo has no displayed credit until retry succeeds", async ({
  page,
}) => {
  await page.route("**/demo/first-light.webp", (route) => route.abort());
  await page.goto("/");
  const hero = page.locator(".hero");
  await expect(hero.getByRole("alert")).toBeVisible();
  await expect(hero.locator(".controls strong")).toHaveCount(0);
  await hero.getByRole("button", { name: "Retry" }).press("Enter");
  await checkSlide(page, 0);
});
