import { expect, test } from "@playwright/test";
import { identity, rest } from "../scripts/synthetic.mjs";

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
  const zone = page.locator(".drop-zone");
  await zone.evaluate(async (element) => {
    const data = new DataTransfer();
    data.items.add(new File(["not an image"], "bad.jpg", { type: "image/jpeg" }));
    element.dispatchEvent(new DragEvent("drop", { bubbles: true, dataTransfer: data }));
  });
  await expect(page.locator(".photo-upload").getByRole("alert")).toContainText("still JPEG, PNG or WebP");
  await expect(page.locator(".photo-previews img")).toHaveCount(0);
  await zone.evaluate(async (element) => {
    const response = await fetch("/demo/crossing.webp");
    const data = new DataTransfer();
    data.items.add(new File([await response.arrayBuffer()], "crossing.webp", { type: "image/webp" }));
    element.dispatchEvent(new DragEvent("drop", { bubbles: true, dataTransfer: data }));
  });
  await expect(page.locator(".photo-previews img")).toHaveCount(1);
  await expect(page.getByRole("radio", { name: "Campus only" })).toBeChecked();
  await page.getByRole("button", { name: "Remove crossing.webp" }).click();
  await expect(page.locator(".photo-previews img")).toHaveCount(0);
});
