import { test, expect } from "@playwright/test";
import { asAdmin } from "./session";
import AxeBuilder from "@axe-core/playwright";
test("unknown and private-looking URLs return 404", async ({ request }) => {
  for (const url of ["/admin/users/42", "/api/submissions", "/student/private"])
    expect((await request.get(url)).status()).toBe(404);
});
test("keyboard navigation, manual slideshow and filtering", async ({
  page,
  isMobile,
}) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByText("Skip to content")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();
  await page.getByLabel("Previous photograph").click();
  await expect(page.locator(".controls")).toContainText("Into the Wind");
  await page.getByLabel("Next photograph").click();
  await expect(page.locator(".controls")).toContainText("First Light");
  if (isMobile) await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("link", { name: "Explore", exact: true }).click();
  await page.getByRole("link", { name: /^street$/i }).click();
  await expect(
    page.locator("figure").filter({ hasText: /Crossing Lines|Last Bus Home/ }),
  ).toHaveCount(2);
  await expect(
    page.getByRole("link", { name: "First Light", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("link", { name: "All", exact: true }).click();
  await expect(
    page.locator("figure").filter({
      hasText: /First Light|Crossing Lines|Last Bus Home|Into the Wind/,
    }),
  ).toHaveCount(4);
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
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(
        Array.from(document.images, (img) => {
          img.loading = "eager";
          return img.decode();
        }),
      );
    });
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
