import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { asAdmin } from "./session";

const paths = ["/", "/about", "/explore", "/members", "/student"];
const viewports = [
  { width: 375, height: 812 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
];

test("Account disclosure stays above page content and closes by pointer and keyboard", async ({
  page,
}, testInfo) => {
  await asAdmin(page);

  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    for (const path of paths) {
      await page.goto(path);
      const trigger = page.getByRole("button", { name: "Account" });
      await trigger.click();
      await expect(trigger).toHaveAttribute("aria-expanded", "true");
      const navigation = page.getByRole("navigation", {
        name: "Account navigation",
      });
      const menu = page.locator(".pop");
      const firstLink = navigation.getByRole("link").first();
      await expect(navigation).toBeVisible();
      await expect(navigation).toBeInViewport();

      if (path === "/explore" && viewport.width === 375) {
        const oldHeaderLayer = await page.addStyleTag({
          content: "main header { position: relative; z-index: 5; }",
        });
        const obscured = await firstLink.evaluate((element) => {
          const rect = element.getBoundingClientRect();
          const hit = document.elementFromPoint(rect.left + 18, rect.top + rect.height / 2);
          return !hit || !element.contains(hit);
        });
        expect(obscured).toBe(true);
        await page.screenshot({
          path: testInfo.outputPath("account-dropdown-before-375.png"),
          fullPage: true,
        });
        await oldHeaderLayer.evaluate((style) => style.parentNode?.removeChild(style));
      }

      const triggerBox = await trigger.boundingBox();
      const menuBox = await menu.boundingBox();
      expect(triggerBox).not.toBeNull();
      expect(menuBox).not.toBeNull();
      expect(Math.abs((triggerBox!.x + triggerBox!.width) - (menuBox!.x + menuBox!.width))).toBeLessThanOrEqual(2);
      expect(menuBox!.x).toBeGreaterThanOrEqual(0);
      expect(menuBox!.x + menuBox!.width).toBeLessThanOrEqual(viewport.width);

      const hitTest = await firstLink.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        const hit = document.elementFromPoint(
          rect.left + Math.min(18, rect.width / 2),
          rect.top + rect.height / 2,
        );
        return {
          ok: !!hit && element.contains(hit),
          top: hit ? `${hit.tagName.toLowerCase()}.${String(hit.className)}` : "none",
          menu: `${rect.x},${rect.y},${rect.width},${rect.height}`,
        };
      });
      expect(hitTest.ok, `${path} at ${viewport.width}px; hit=${JSON.stringify(hitTest)}`).toBe(true);
      await expect(menu).toHaveCSS("background-color", "rgb(24, 24, 24)");

      if (path === "/") {
        await page.screenshot({
          path: testInfo.outputPath(`account-dropdown-after-${viewport.width}.png`),
          fullPage: true,
        });
        if (viewport.width === 1440) {
          const { violations } = await new AxeBuilder({ page })
            .include(".site-header")
            .analyze();
          expect(violations.map((violation) => violation.id)).toEqual([]);
        }
      }

      await trigger.press("Escape");
      await expect(navigation).toHaveCount(0);
      await expect(trigger).toBeFocused();

      await trigger.press("Enter");
      await page.keyboard.press("Tab");
      await expect(firstLink).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(trigger).toBeFocused();

      await trigger.click();
      await page.mouse.click(10, 200);
      await expect(navigation).toHaveCount(0);
    }
  }
});
