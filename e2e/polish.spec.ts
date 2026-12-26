import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { identity, rest } from "../scripts/synthetic.mjs";
import { mkdir, readFile } from "node:fs/promises";

test("dragged photographs validate before preview and remain removable", async ({ page }) => {
  const owner = await identity();
  expect((await rest("profiles", owner.token, {
    username: "drag_" + owner.id.slice(0, 8),
    display_name: "Synthetic drag test",
    visibility: "private",
  })).ok).toBe(true);
  await page.context().addCookies([{ name: "tpc-session", value: owner.token,
    url: "http://127.0.0.1:3100" }]);
  await page.goto("/student/upload");
  await expect(page.getByRole("heading", { name: "Upload", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Prepare your frames" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Details & audience" })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Campus only" })).toBeChecked();
  await page.getByLabel("Photographs").focus();
  await expect(page.getByLabel("Photographs")).toBeFocused();
  const chooserPromise = page.waitForEvent("filechooser");
  await page.getByText("Browse files", { exact: true }).click();
  const chooser = await chooserPromise;
  expect(chooser.isMultiple()).toBe(true);
  await chooser.setFiles([]);
  const zone = page.getByTestId("photo-drop-zone");
  await zone.evaluate(async (element) => {
    const data = new DataTransfer();
    data.items.add(new File(["not an image"], "bad.jpg", { type: "image/jpeg" }));
    element.dispatchEvent(new DragEvent("drop", { bubbles: true, dataTransfer: data }));
  });
  await expect(page.locator(".photo-upload").getByRole("alert")).toContainText("still JPEG, PNG or WebP");
  await expect(page.locator(".photo-previews img")).toHaveCount(0);
  const fixture = Array.from(await readFile("test-fixtures/photos/crossing.webp"));
  await zone.evaluate(async (element, bytes) => {
    const data = new DataTransfer();
    data.items.add(new File([new Uint8Array(bytes)], "crossing.webp", { type: "image/webp" }));
    element.dispatchEvent(new DragEvent("drop", { bubbles: true, dataTransfer: data }));
  }, fixture);
  await expect(page.locator(".photo-previews img")).toHaveCount(1);
  await expect(page.getByText("crossing.webp", { exact: true })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Campus only" })).toBeChecked();
  const preview = page.locator(".photo-previews img");
  await preview.evaluate((image: HTMLImageElement) => image.decode());
  await mkdir("test-results/m8-upload", { recursive: true });
  for (const viewport of [
    { width: 375, height: 812 },
    { width: 768, height: 1024 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: `test-results/m8-upload/upload-${viewport.width}.png`, fullPage: true });
  }
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(({ id }) => id)).toEqual([]);
  await page.getByRole("button", { name: "Remove frame: crossing.webp" }).click();
  await expect(page.locator(".photo-previews img")).toHaveCount(0);
});
