import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("editorial homepage stays readable and media stays on the authorized route", async ({
  page,
}, testInfo) => {
  for (const viewport of [
    { width: 375, height: 812 },
    { width: 768, height: 1024 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveAccessibleName(
      "Every frame tells a story.",
    );
    await expect(
      page.getByRole("link", { name: "Explore photographs" }).first(),
    ).toHaveAttribute("href", "/explore");
    await expect(
      page.locator("main").getByRole("link", { name: "Sign in" }),
    ).toHaveAttribute("href", "/sign-in");
    await expect(
      page.getByText(/limited to approved beta testers/),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Meet the collective" }),
    ).toHaveAttribute("href", "/members");
    for (const memberName of [
      "Aryan Kapil",
      "Jalaj Maheshwari",
      "Mantavya Anand",
    ]) {
      await expect(
        page.getByRole("link", { name: new RegExp(memberName) }),
      ).toHaveAttribute("href", "/members");
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);

    const sources = await page
      .locator(".photo-image img")
      .evaluateAll((images) =>
        images.map((image) => (image as HTMLImageElement).getAttribute("src")),
      );
    expect(
      sources.every((source) => source?.startsWith("/media/") ?? true),
    ).toBe(true);
    expect(await page.locator('img[src*="/_next/image"]').count()).toBe(0);
    const heroImage = page.locator(".photo-image img[alt]").first();
    await expect(heroImage).toBeVisible();
    const decoded = await heroImage.evaluate(
      async (image: HTMLImageElement) => {
        await image.decode();
        return { width: image.naturalWidth, height: image.naturalHeight };
      },
    );
    expect(decoded.width).toBeGreaterThan(0);
    expect(decoded.height).toBeGreaterThan(0);
    const mediaSource = await heroImage.getAttribute("src");
    expect(mediaSource).not.toBeNull();
    if (!mediaSource) throw new Error("Public hero image has no media URL");
    const mediaResponse = await page.request.get(mediaSource);
    expect(mediaResponse.status()).toBe(200);
    expect(mediaResponse.headers()["cache-control"]).toContain("no-store");
    expect(
      (await page.request.get("/api/local-design-reference/05")).status(),
    ).toBe(404);

    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(
      violations.map(({ id, nodes }) => [
        id,
        nodes.map(({ target }) => target),
      ]),
    ).toEqual([]);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: testInfo.outputPath(`home-${viewport.width}.png`),
      fullPage: true,
    });
  }
});

test("failed public photography has a clear retry state", async ({ page }) => {
  let requests = 0;
  await page.route("**/media/**", (route) => {
    requests++;
    return route.fulfill({ status: 503, body: "Unavailable" });
  });
  await page.goto("/");
  const failedPhotograph = page
    .getByRole("alert")
    .filter({ hasText: "Could not load this photograph." })
    .first();
  await expect(failedPhotograph).toBeVisible();
  await expect(failedPhotograph).toHaveCSS(
    "background-color",
    "rgb(231, 222, 206)",
  );
  await expect.poll(() => requests).toBeGreaterThan(0);
  await failedPhotograph.getByRole("button", { name: "Retry" }).click();
  await expect(failedPhotograph).toBeVisible();
  await expect.poll(() => requests).toBeGreaterThan(1);
});
