import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.describe("members collective", () => {
  test.use({ hasTouch: true });

  test("keeps the honeycomb usable at mobile, tablet and desktop widths", async ({
    page,
  }, testInfo) => {
    for (const viewport of [
      { width: 375, height: 812 },
      { width: 768, height: 1024 },
      { width: 1440, height: 900 },
    ]) {
      await page.setViewportSize(viewport);
      await page.goto("/members");
      await expect(page.getByRole("heading", { level: 1 })).toHaveAccessibleName(
        "The people behind the lens.",
      );
      await expect(page.getByTestId("member-tile")).toHaveCount(3);
      await expect(page.getByText("Portrait pending approval")).toHaveCount(3);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      ).toBe(true);
      const tileCount = await page.getByTestId("member-tile").count();
      for (let index = 0; index < tileCount; index++) {
        const tile = page.getByTestId("member-tile").nth(index);
        await tile.scrollIntoViewIfNeeded();
        const centerHit = await tile.evaluate((element) => {
          const box = element.getBoundingClientRect();
          const target = document.elementFromPoint(
            box.left + box.width / 2,
            box.top + box.height / 2,
          );
          return target?.closest('[data-testid="member-tile"]') === element;
        });
        expect(centerHit).toBe(true);
      }
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(
        violations.map((violation) => ({
          id: violation.id,
          nodes: violation.nodes.map((node) => ({
            target: node.target,
            summary: node.failureSummary,
          })),
        })),
      ).toEqual([]);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.mouse.move(viewport.width - 20, viewport.height - 20);
      await page.screenshot({
        path: testInfo.outputPath(`members-${viewport.width}.png`),
        fullPage: true,
      });
    }

    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/members");
    const first = page.getByRole("button", {
      name: /Aryan Kapil.*President/,
    });

    // Tap uses the same native button as mouse and touch input.
    await first.tap();
    const returnToPortrait = page.getByRole("button", {
      name: "Show portrait for Aryan Kapil",
    });
    await expect(returnToPortrait).toBeFocused();
    await expect(page.getByRole("heading", { name: "Aryan Kapil" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Instagram for/ })).toHaveCount(0);
    await expect(page.locator('a[href^="/people/"]')).toHaveCount(0);
    await page.waitForTimeout(450);
    const firstTile = page.getByTestId("member-tile").first();
    const firstTileBox = await firstTile.boundingBox();
    if (!firstTileBox) throw new Error("First member tile is not visible");
    await firstTile.click({
      position: { x: firstTileBox.width / 2, y: firstTileBox.height / 2 },
    });
    await expect(first).toBeFocused();
    await first.press("Enter");
    await expect(returnToPortrait).toBeFocused();
    await returnToPortrait.press("Space");
    await expect(first).toBeFocused();

    const third = page.getByRole("button", { name: /Mantavya Anand.*Secretary/ });
    await third.click();
    const thirdBack = page.getByRole("button", {
      name: "Show portrait for Mantavya Anand",
    });
    await expect(thirdBack).toBeFocused();
    await thirdBack.click();
    await expect(third).toBeFocused();

    // Keyboard activation opens the next tile and moves focus onto its back.
    const second = page.getByRole("button", {
      name: /Jalaj Maheshwari.*Secretary/,
    });
    await second.focus();
    await second.press("Enter");
    await expect(
      page.getByRole("button", { name: "Show portrait for Jalaj Maheshwari" }),
    ).toBeFocused();
  });
});

test("reduced-motion preference removes the flip duration without removing the interaction", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/members");
  const tile = page.getByRole("button", {
    name: /Aryan Kapil.*President/,
  });
  const duration = await page.getByTestId("member-tile").first().locator("div").nth(0).evaluate(
    (element) => getComputedStyle(element).transitionDuration,
  );
  expect(Number.parseFloat(duration)).toBeLessThanOrEqual(0.001);
  await tile.click();
  await expect(page.getByRole("button", { name: "Show portrait for Aryan Kapil" })).toBeFocused();
});
