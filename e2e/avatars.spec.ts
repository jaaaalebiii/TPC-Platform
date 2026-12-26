import { createHash } from "node:crypto";
import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { identity, rest } from "../scripts/synthetic.mjs";
import { asAdmin } from "./session";

const base = "http://127.0.0.1:3100";
test("profile picture crop, private media, content validation and withdrawal", async ({ page, request, browser }) => {
  const owner = await identity();
  const username = "avatar_" + owner.id.slice(0, 8);
  expect((await rest("profiles", owner.token, {
    username, display_name: "Synthetic avatar photographer", visibility: "private",
  })).ok).toBe(true);
  await page.context().addCookies([{ name: "tpc-session", value: owner.token, url: base }]);
  await page.goto("/student/profile");
  await expect(page.getByRole("heading", { name: "Your portfolio" })).toBeVisible();
  await page.getByRole("link", { name: "Edit profile and picture" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Edit profile" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Personal details" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Links" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Privacy" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove photo" })).toHaveCount(0);
  const photoInput = page.locator('input[type="file"][accept*="image/webp"]');
  await photoInput.focus();
  await expect(photoInput).toBeFocused();
  const picker = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Upload photo" }).click();
  expect((await picker).isMultiple()).toBe(false);
  await photoInput.setInputFiles({ name: "not-an-image.txt", mimeType: "text/plain", buffer: Buffer.from("not an image") });
  await expect(page.locator(".avatar-editor [role=alert]")).toContainText("Choose still JPEG");
  await photoInput.setInputFiles({ name: "large.png", mimeType: "image/png", buffer: Buffer.alloc(5 * 1024 * 1024 + 1) });
  await expect(page.locator(".avatar-editor [role=alert]")).toContainText("up to 5 MB");
  await photoInput.setInputFiles("test-fixtures/photos/crossing.webp");
  const cropDialog = page.getByRole("dialog", { name: "Crop profile picture" });
  await expect(cropDialog).toBeVisible();
  await expect(page.getByText("Selected: crossing.webp")).toBeVisible();
  await expect(cropDialog.getByText("Previewing crossing.webp")).toBeVisible();
  const preview = cropDialog.getByRole("img", { name: "Circular crop preview" });
  await expect(preview).toBeVisible();
  await cropDialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(cropDialog).not.toBeVisible();
  await photoInput.setInputFiles("test-fixtures/photos/crossing.webp");
  await expect(cropDialog).toBeVisible();
  await preview.focus();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("+");
  await preview.hover();
  await page.mouse.wheel(0, -120);
  const bounds = await preview.boundingBox();
  expect(bounds).not.toBeNull();
  await page.mouse.move(bounds!.x + bounds!.width / 2, bounds!.y + bounds!.height / 2);
  await page.mouse.down();
  await page.mouse.move(bounds!.x + bounds!.width / 2 + 30, bounds!.y + bounds!.height / 2 + 12, { steps: 5 });
  await page.mouse.up();
  await cropDialog.getByLabel("Zoom").evaluate((element: HTMLInputElement) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    setter.call(element, "1.5");
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await expect.poll(() => preview.evaluate((canvas: HTMLCanvasElement) =>
    canvas.getContext("2d")!.getImageData(128, 128, 1, 1).data[3])).toBe(255);
  const crop = await preview.evaluate((canvas: HTMLCanvasElement) => ({
    pixel: Array.from(canvas.getContext("2d")!.getImageData(128, 128, 1, 1).data).slice(0, 3),
  }));
  await page.getByRole("button", { name: "Save picture" }).click();
  await expect(page.getByText("Profile picture saved.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove photo" })).toBeVisible();
  await expect(page.locator(".bar .avatar img")).toBeVisible();
  const small = base + `/avatar/${username}/small`;
  const medium = base + `/avatar/${username}/medium`;
  const own = await page.request.get(small);
  expect(own.status()).toBe(200);
  expect(own.headers()["cache-control"]).toMatch(/private.*no-store/);
  const metadata = await sharp(Buffer.from(await own.body())).metadata();
  expect(metadata.format).toBe("webp");
  expect([metadata.width, metadata.height]).toEqual([128, 128]);
  expect(metadata.exif).toBeUndefined();
  const savedPixel = await sharp(Buffer.from(await own.body())).extract({ left: 64, top: 64, width: 1, height: 1 }).raw().toBuffer();
  expect(Math.max(...crop.pixel.map((value, index) => Math.abs(value - savedPixel[index]!)))).toBeLessThan(40);
  const large = await page.request.get(medium);
  expect([ (await sharp(Buffer.from(await large.body())).metadata()).width,
    (await sharp(Buffer.from(await large.body())).metadata()).height ]).toEqual([512,512]);
  expect((await request.get(small)).status()).toBe(404);
  expect((await request.get(`/_next/image?url=${encodeURIComponent(`/avatar/${username}/small`)}&w=128&q=75`)).status()).toBe(404);
  expect((await request.get(base + `/people/${username}`)).status()).toBe(404);
  expect((await rest("profiles?username=eq." + username, owner.token, { visibility: "public" }, "PATCH")).ok).toBe(true);
  expect((await request.get(small)).status()).toBe(200);
  const adminContext = await browser.newContext();
  const admin = await adminContext.newPage();
  try {
    await asAdmin(admin);
    await admin.goto(base + "/admin/members");
    const member = admin.locator(".member-card").filter({ hasText: owner.email });
    await member.getByLabel("Moderation reason").fill("Synthetic avatar moderation");
    await member.getByRole("button", { name: "Hide profile picture" }).click();
    await expect(member.getByRole("button", { name: "Restore profile picture" })).toBeVisible();
    expect((await request.get(small)).status()).toBe(404);
    await member.getByLabel("Moderation reason").fill("Synthetic avatar restoration");
    await member.getByRole("button", { name: "Restore profile picture" }).click();
    await expect(member.getByRole("button", { name: "Hide profile picture" })).toBeVisible();
    expect((await request.get(small)).status()).toBe(200);
  } finally { await adminContext.close(); }
  await page.goto("/student/profile");
  await expect(page.locator(".portfolio-heading .avatar img")).toBeVisible();
  await page.goto("/student/upload");
  await page.getByLabel("Photographs").setInputFiles("test-fixtures/photos/last-bus.webp");
  const caption = "Synthetic avatar attribution";
  await page.getByLabel("Caption").fill(caption);
  await page.getByRole("radio", { name: "Public" }).check();
  await page.getByRole("button", { name: "Publish photographs" }).click();
  await expect(page.getByRole("heading", { name: caption })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Conversation" })).toBeVisible();
  await page.getByLabel("Add a comment").fill("Synthetic avatar comment");
  await page.getByRole("button", { name: "Post comment" }).click();
  const commentAvatar = page.locator("section").filter({
    has: page.getByRole("heading", { name: "Conversation" }),
  }).locator("article .avatar img");
  await expect(commentAvatar).toBeVisible();
  await expect.poll(() => commentAvatar.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  await page.goto("/explore");
  const feedAvatar = page.locator(`.prints .avatar img[src^="/avatar/${username}/small"]`);
  await expect(feedAvatar).toBeVisible();
  await expect.poll(() => feedAvatar.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  await page.goto("/student/profile/edit");
  expect((await rest("profiles?username=eq." + username, owner.token, { visibility: "private" }, "PATCH")).ok).toBe(true);
  expect((await request.get(small)).status()).toBe(404);
  const garbage = Buffer.from("not a decoded photograph");
  const bad = await page.request.put(base + "/api/avatar", { data: garbage, headers: {
    origin: base, "x-image-size": String(garbage.length),
    "x-image-sha256": createHash("sha256").update(garbage).digest("hex"),
    "x-crop-x": "0.5", "x-crop-y": "0.5", "x-crop-zoom": "1",
  } });
  expect(bad.status()).toBe(422);
  expect((await request.put(base + "/api/avatar", { data: garbage, headers: { origin: base } })).status()).toBe(401);
  await page.getByRole("button", { name: "Remove photo" }).click();
  await expect(page.getByText("Profile picture removed.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove photo" })).toHaveCount(0);
  expect((await page.request.get(small)).status()).toBe(404);
});
