import { test, expect } from "@playwright/test";
import { asAdmin } from "./session";
import AxeBuilder from "@axe-core/playwright";
test("unknown and private-looking URLs return 404", async ({ request }) => {
  for (const url of ["/admin/users/42", "/api/submissions", "/student/private"])
    expect((await request.get(url)).status()).toBe(404);
  expect((await request.get("/demo/crossing.webp")).status()).toBe(404);
});
test("keyboard navigation, editorial homepage and Explore filtering", async ({
  page,
  isMobile,
}) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByText("Skip to content")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();
  await expect(
    page.getByRole("heading", { name: "Every frame tells a story." }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Explore photographs" }).first(),
  ).toHaveAttribute("href", "/explore");
  if (isMobile) await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("link", { name: "Explore", exact: true }).click();
  await page.getByRole("link", { name: /^street$/i }).click();
  await expect(page).toHaveURL(/\/explore\?category=street$/);
  const streetCards = page.locator("[data-count] figure");
  await expect.poll(() => streetCards.count()).toBeGreaterThan(0);
  const streetMetadata = await streetCards.locator("figcaption small").allTextContents();
  expect(streetMetadata.length).toBeGreaterThan(0);
  expect(streetMetadata.every((metadata) => metadata.toLowerCase().includes("street"))).toBe(true);
  await page.getByRole("link", { name: "All", exact: true }).click();
  await expect(page).toHaveURL("/explore");
  await expect(page.getByRole("link", { name: "All", exact: true })).toHaveAttribute(
    "aria-current",
    "true",
  );
  await expect.poll(() => page.locator("[data-count] figure").count()).toBeGreaterThan(0);
});
test("switch layouts, dismiss with Escape and follow local navigation", async ({
  page,
  isMobile,
}) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Prototype" })).toHaveCount(0);
  await asAdmin(page);
  await page.reload();
  const trigger = page.getByRole("button", { name: "Account" });
  await trigger.press("Enter");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await trigger.click();
  await page.getByText("Student community", { exact: true }).click();
  await page.getByRole("link", { name: "Upload" }).click();
  await expect(page).toHaveURL("/student/upload");
  await expect(page.getByLabel("Photographs")).toBeEnabled();
  await expect(
    page.getByRole("button", { name: "Publish photographs" }),
  ).toBeVisible();
  await trigger.click();
  await expect(
    page.getByRole("navigation", { name: "Account navigation" }),
  ).toBeInViewport({ ratio: 1 });
  await page
    .getByRole("link", { name: "Committee admin", exact: true })
    .click();
  if (isMobile) await page.getByRole("button", { name: "Menu" }).click();
  await page
    .getByRole("navigation", { name: "Committee admin" })
    .getByText("Members")
    .click();
  await expect(
    page.getByRole("button", { name: "Update member" }).first(),
  ).toBeVisible();
});
test("layout accessibility and media", async ({ page }, info) => {
  for (const path of ["/", "/student", "/admin"]) {
    if (path === "/student") await asAdmin(page);
    await page.goto(path);
    const undecoded = await page.evaluate(async () => {
      await document.fonts.ready;
      return Promise.all(
        Array.from(document.images, (img) => {
          img.loading = "eager";
          return img.decode().then(
            () => null,
            (error: unknown) => ({
              src: img.currentSrc || img.src,
              alt: img.alt,
              complete: img.complete,
              naturalWidth: img.naturalWidth,
              naturalHeight: img.naturalHeight,
              error: error instanceof Error ? error.message : String(error),
            }),
          );
        }),
      );
    });
    const imageFailures = undecoded.filter((item) => item !== null);
    const unexpectedImageFailures = [];
    for (const image of imageFailures) {
      if (!image) continue;
      const url = new URL(image.src);
      const response = await page.request.get(url.toString());
      if (url.pathname.startsWith("/avatar/") && response.status() === 404) {
        // An absent or unauthorized optional avatar is intentionally rendered
        // as initials by Avatar. Verify that fallback instead of requiring its
        // deliberately private media route to decode.
        await expect(page.locator(`img[src^="${url.pathname}"]`)).toHaveCount(0);
        expect(
          await page.locator(".avatar").evaluateAll((avatars) =>
            avatars.some((avatar) => !!avatar.textContent?.trim()),
          ),
          `Missing avatar did not fall back to initials on ${path}: ${url.pathname}`,
        ).toBe(true);
      } else {
        unexpectedImageFailures.push({
          ...image,
          status: response.status(),
          contentType: response.headers()["content-type"] ?? null,
        });
      }
    }
    expect(unexpectedImageFailures, `Undecoded images on ${path}`).toEqual([]);
    await page.screenshot({
      path: info.outputPath(path.slice(1) || "home") + ".png",
      fullPage: true,
    });
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect
      .soft(
        violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
        path,
      )
      .toEqual([]);
  }
});

test("committee workspace stays readable and contained across viewports", async ({ page }, info) => {
  await asAdmin(page);
  for (const viewport of [
    { width: 375, height: 812 },
    { width: 768, height: 1024 },
    { width: 1440, height: 1000 },
  ]) {
    await page.setViewportSize(viewport);
    for (const path of [
      "/admin",
      "/admin/members",
      "/admin/moderation",
      "/admin/contests",
      "/admin/events",
    ]) {
      await page.goto(path);
      await expect(page.locator("main")).toBeVisible();
      const dimensions = await page.evaluate(() => ({
        viewport: document.documentElement.clientWidth,
        content: document.documentElement.scrollWidth,
        shell: document.querySelector(".site-header .bar")?.getBoundingClientRect().toJSON(),
        shellStyle: document.querySelector(".site-header .bar") ? getComputedStyle(document.querySelector(".site-header .bar")!).width : "missing",
        overflow: Array.from(document.body.querySelectorAll("*"))
          .map((element) => ({
            tag: element.tagName,
            className: typeof element.className === "string" ? element.className : "",
            right: Math.ceil(element.getBoundingClientRect().right),
            text: element.textContent?.trim().slice(0, 48) ?? "",
          }))
          .filter((element) => element.right > document.documentElement.clientWidth + 1)
          .slice(0, 5),
      }));
      expect(dimensions.content, `${path} at ${viewport.width}px; dimensions: ${JSON.stringify(dimensions)}`).toBeLessThanOrEqual(dimensions.viewport);
      if (path === "/admin") {
        await page.screenshot({
          path: info.outputPath(`committee-dashboard-${viewport.width}.png`),
          fullPage: true,
        });
      }
    }
  }
});
