import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("About page keeps its editorial story, public photo boundary and responsive accessibility", async ({
  page,
}, testInfo) => {
  for (const viewport of [
    { width: 375, height: 812 },
    { width: 768, height: 1024 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto("/about");
    await expect(page.getByRole("heading", { level: 1 })).toHaveAccessibleName(
      "More than photographs. A way of seeing.",
    );
    const headlineLines = page.locator("#about-title > :is(span, em)");
    const lineCount = await headlineLines.count();
    for (let i = 1; i < lineCount; i++) {
      const previous = await headlineLines.nth(i - 1).boundingBox();
      const current = await headlineLines.nth(i).boundingBox();
      expect(previous && current && previous.y + previous.height <= current.y + 1).toBe(true);
    }
    await expect(
      page.getByRole("heading", { name: "Life through our lenses." }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Member sign in" }),
    ).toHaveAttribute("href", "/sign-in");
    await expect(
      page.getByRole("link", { name: "Meet the collective" }),
    ).toHaveAttribute("href", "/members");
    const committeePreview = page.getByTestId("member-grid");
    await expect(committeePreview.getByTestId("member-tile")).toHaveCount(3);
    await expect(committeePreview.locator("img")).toHaveCount(0);
    const firstMember = committeePreview.getByTestId("member-front").first();
    await firstMember.focus();
    await page.keyboard.press("Enter");
    await expect(firstMember).toHaveAttribute("aria-expanded", "true");
    await committeePreview.getByRole("button", { name: /Show portrait for/ }).first().click();
    await expect(firstMember).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByText(/Synthetic data and imagery/)).toBeVisible();
    await expect(page.getByTestId("about-hero-credit")).toBeVisible();
    await expect.poll(() => page.getByTestId("about-hero-photo").locator("img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    const images = await page.locator("main img").evaluateAll((nodes) =>
      nodes.map((node) => ({ src: (node as HTMLImageElement).getAttribute("src"), alt: node.getAttribute("alt") })),
    );
    expect(images.length).toBeGreaterThan(0);
    expect(images.every((image) => image.src?.includes("/media/"))).toBe(true);
    expect(images.every((image) => !!image.alt?.trim())).toBe(true);
    await expect(page.getByText("Synthetic avatar attribution", { exact: true })).toHaveCount(0);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((violation) => violation.id)).toEqual([]);
    await page.screenshot({
      path: testInfo.outputPath(`about-${viewport.width}.png`),
      fullPage: true,
    });
  }
});

test("About hero shows an editorial recovery frame when authorized media is unavailable", async ({ page }) => {
  await page.route("**/media/**", (route) => route.fulfill({ status: 404 }));
  await page.goto("/about");
  await expect(page.getByText("TPC / FRAME UNAVAILABLE")).toBeVisible();
  await expect(page.getByText("This photograph is not available on this visit.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(page.getByText("On view / public gallery")).toHaveCount(0);
  await expect(page.getByTestId("about-hero-credit").locator("a")).toHaveCount(0);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("TPC / FRAME UNAVAILABLE")).toBeVisible();
});
