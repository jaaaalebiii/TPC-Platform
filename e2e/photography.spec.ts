import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { identity, rest } from "../scripts/synthetic.mjs";
import { createHash, randomUUID } from "node:crypto";
import { database } from "../scripts/db.mjs";
import { mkdir, readFile } from "node:fs/promises";
import sharp from "sharp";
import exifr from "exifr";

const base = "http://127.0.0.1:3100";
async function account() {
  const user = await identity();
  expect(
    (
      await rest("profiles", user.token, {
        username: "photo_" + user.id.slice(0, 8),
        display_name: "Photography test member",
        visibility: "public",
      })
    ).ok,
  ).toBe(true);
  return user;
}
test("mobile-ready multiple upload, reactions, portfolio, visibility, and deletion", async ({
  page,
  browser,
  request,
}, testInfo) => {
  const author = await account();
  await page
    .context()
    .addCookies([{ name: "tpc-session", value: author.token, url: base }]);
  await page.goto("/student/upload");
  await page
    .getByLabel("Photographs")
    .setInputFiles(["public/demo/crossing.webp", "public/demo/last-bus.webp"]);
  await expect(page.locator(".photo-previews img")).toHaveCount(2);
  const caption = "Synthetic upload " + randomUUID();
  await page.getByLabel("Caption").fill(caption);
  await expect(page.getByRole("radio", { name: "Campus only" })).toBeChecked();
  await page.getByLabel("Category").selectOption("street");
  // Let the first slot persist, then interrupt the second PUT after sending
  // a measurably shorter stream to the real worker.
  let uploads = 0;
  await page.route("**/api/photography/upload/**", async (route) => {
    if (++uploads !== 2) return route.continue();
    const bytes = await readFile("public/demo/last-bus.webp");
    const partial = await page.request.put(route.request().url(), {
      headers: { origin: base },
      data: bytes.subarray(0, 100),
    });
    expect(partial.status()).toBe(422);
    expect(await partial.json()).toEqual({ message: "Upload was incomplete." });
    await route.abort();
  });
  await page.getByRole("button", { name: "Publish photographs" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Upload interrupted" }),
  ).toBeVisible();
  const storage = await page.evaluate(() =>
    Object.entries(localStorage).filter(([key]) =>
      key.startsWith("tpc:photo-operation:"),
    ),
  );
  expect(storage).toEqual([
    [
      expect.stringMatching(
        new RegExp("^tpc:photo-operation:" + author.id + ":[0-9a-f-]{36}$"),
      ),
      "1",
    ],
  ]);
  const operation = storage[0]![0].split(":").at(-1);
  const statusPath = base + "/api/photography?operation=" + operation;
  expect((await request.get(statusPath)).status()).toBe(401);
  const ownStatus = await page.request.get(statusPath);
  expect(ownStatus.headers()["cache-control"]).toMatch(/private.*no-store/);
  expect(await ownStatus.json()).toMatchObject([
    { state: "draft", images: [{ ready: true }, { ready: false }] },
  ]);
  const db = database(true);
  await db.connect();
  try {
    const rows = (
      await db.query(
        "select i.ready from public.photo_images i join public.photo_posts p on p.id=i.post_id where p.owner=$1 order by i.position",
        [author.id],
      )
    ).rows;
    expect(rows.map((row) => row.ready)).toEqual([true, false]);
  } finally {
    await db.end();
  }
  await page.reload();
  await expect(page.getByLabel("Caption")).toHaveValue(caption);
  await page
    .getByLabel("Photographs")
    .setInputFiles(["public/demo/last-bus.webp", "public/demo/crossing.webp"]);
  await expect(page.locator(".photo-upload").getByRole("alert")).toContainText(
    "original photographs",
  );
  await expect(page.locator(".photo-previews img")).toHaveCount(0);
  await page
    .getByLabel("Photographs")
    .setInputFiles(["public/demo/crossing.webp", "public/demo/last-bus.webp"]);
  await expect(page.locator(".photo-previews img")).toHaveCount(2);
  await page.route("**/api/photography", async (route) => {
    if (
      route.request().method() !== "POST" ||
      route.request().postDataJSON().action !== "publish"
    )
      return route.continue();
    const committed = await route.fetch();
    expect(committed.ok()).toBe(true);
    await route.abort();
  });
  await page.getByRole("button", { name: "Retry upload" }).click();
  await expect(page.locator(".photo-upload").getByRole("alert")).toBeVisible();
  expect(uploads).toBe(3);
  await page.reload();
  await expect(
    page.getByText("This upload was already published."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Retry upload" })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: "View published post" }).click();
  await expect(page).toHaveURL(/\/photos\//, { timeout: 30000 });
  await expect(page.getByRole("heading", { name: caption })).toBeVisible();
  await expect(
    page.locator('section[aria-label="Photograph viewer"] .photo-image img'),
  ).toHaveCount(1);
  await expect(
    page.getByRole("button", { name: "Next photograph" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Previous photograph" }),
  ).toHaveCount(0);

  const viewerImage = page.locator(
    'section[aria-label="Photograph viewer"] .photo-image img',
  );
  await viewerImage.evaluate((image: HTMLImageElement) => image.decode());
  const firstSource = await viewerImage.getAttribute("src");
  expect(firstSource).not.toBeNull();
  const firstPath = new URL(base + firstSource!).pathname;
  let releaseSecond!: () => void;
  const delayedSecond = new Promise<void>((resolve) => {
    releaseSecond = resolve;
  });
  let secondStarted = false;
  await page.route("**/media/**", async (route) => {
    if (new URL(route.request().url()).pathname !== firstPath) {
      secondStarted = true;
      await delayedSecond;
    }
    await route.continue();
  });

  await page.keyboard.press("ArrowRight");
  await expect(page.getByText("02 / 02")).toBeVisible();
  await expect
    .poll(() => secondStarted)
    .toBe(true);
  await expect(
    page.locator('section[aria-label="Photograph viewer"]').getByRole("status"),
  ).toBeVisible();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByText("01 / 02")).toBeVisible();
  await expect(viewerImage).toHaveAttribute("alt", caption + " (photo 1)");
  releaseSecond();
  await page.waitForLoadState("networkidle");
  await expect(viewerImage).toHaveAttribute("alt", caption + " (photo 1)");

  if (testInfo.project.use.hasTouch) {
    const next = page.getByRole("button", { name: "Next photograph" });
    const box = await next.boundingBox();
    expect(box).not.toBeNull();
    await page.touchscreen.tap(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await expect(page.getByText("02 / 02")).toBeVisible();
    const previous = page.getByRole("button", { name: "Previous photograph" });
    const previousBox = await previous.boundingBox();
    expect(previousBox).not.toBeNull();
    await page.touchscreen.tap(
      previousBox!.x + previousBox!.width / 2,
      previousBox!.y + previousBox!.height / 2,
    );
  }
  await expect(page.getByText("01 / 02")).toBeVisible();
  const post = page.url().split("/").at(-1)!;
  const check = database(true);
  await check.connect();
  try {
    const expectedBytes = await Promise.all(
      ["crossing", "last-bus"].map(
        async (file) =>
          (await readFile(`public/demo/${file}.webp`)).length + 5242880,
      ),
    );
    const usage = await check.query(
      "select p.id,p.published_at is not null as published,sum(i.source_bytes+5242880)::int as quota from public.photo_posts p join public.photo_images i on i.post_id=p.id where p.owner=$1 group by p.id",
      [author.id],
    );
    expect(usage.rows).toEqual([
      {
        id: post,
        published: true,
        quota: expectedBytes.reduce((a, b) => a + b, 0),
      },
    ]);
  } finally {
    await check.end();
  }
  const images = await page
    .locator(".photo-image img")
    .evaluateAll((items) => items.map((el) => el.getAttribute("src")!));
  await mkdir("test-results/m8-phase6c", { recursive: true });
  for (const viewport of [
    { width: 375, height: 812 },
    { width: 768, height: 1024 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto("/student");
    await expect(page.getByRole("heading", { level: 1, name: "Discover" })).toBeVisible();
    await expect(page.locator('[data-feed-kind="campus-community"]')).toBeVisible();
    await expect(page.getByRole("group", { name: "Filter photos" })).toBeVisible();
    const campusCard = page.locator('[data-feed-kind="campus-community"] figure').filter({ has: page.getByRole("link", { name: caption, exact: true }) });
    await expect(campusCard).toBeVisible();
    const campusImage = campusCard.locator(".photo-image img");
    await campusImage.evaluate((image: HTMLImageElement) => image.decode());
    expect(await campusImage.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    expect(await campusImage.getAttribute("src")).toMatch(/^\/media\//);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: `test-results/m8-phase6c/student-discover-${viewport.width}.png`, fullPage: true });
  }
  expect((await new AxeBuilder({ page }).analyze()).violations.map(({ id }) => id)).toEqual([]);
  await page.goto("/student?category=wildlife");
  await expect(page.getByRole("status")).toContainText("No wildlife photographs visible to your account yet.");
  await page.screenshot({ path: "test-results/m8-phase6c/student-discover-empty-1440.png", fullPage: true });
  const anonymous = await browser.newContext();
  try {
    const anonymousPage = await anonymous.newPage();
    await anonymousPage.goto("/explore");
    await expect(anonymousPage.getByRole("link", { name: caption, exact: true })).toHaveCount(0);
    expect((await anonymous.request.get(base + "/photos/" + post)).status()).toBe(404);
    expect((await anonymous.request.get(base + images[0])).status()).toBe(404);
  } finally {
    await anonymous.close();
  }
  await page.goto(base + "/photos/" + post);
  const viewer = await browser.newContext();
  try {
    expect((await viewer.request.get(base + images[0])).status()).toBe(404);
    const student = await account();
    await viewer.addCookies([
      { name: "tpc-session", value: student.token, url: base },
    ]);
    const other = await viewer.newPage();
    await other.goto(page.url());
    expect((await viewer.request.get(base + images[0])).status()).toBe(200);
    await other.getByRole("button", { name: "Like", exact: true }).click();
    await expect(other.getByRole("button", { name: "Unlike" })).toBeVisible();
    await other.getByRole("button", { name: "Bookmark", exact: true }).click();
    await expect(
      other.getByRole("button", { name: "Remove bookmark" }),
    ).toBeVisible();
    await other.getByLabel("Add a comment").fill("Synthetic comment");
    await other.getByRole("button", { name: "Post comment" }).click();
    await expect(
      other.getByText("Synthetic comment", { exact: true }),
    ).toBeVisible();
    await other.goto(base + "/student?view=saved");
    await expect(other.getByText(caption, { exact: true })).toBeVisible();
    await other.goto(base + "/people/photo_" + author.id.slice(0, 8));
    await expect(other.getByText(caption, { exact: true })).toBeVisible();
    await page.getByText("Edit or delete post").click();
    await page.getByLabel("Visibility").selectOption("private");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect
      .poll(async () => (await viewer.request.get(base + images[0])).status())
      .toBe(404);
    const own = await page.request.get(base + images[0]);
    expect(own.status()).toBe(200);
    expect(own.headers()["cache-control"]).toMatch(/private.*no-store/);
    if (!(await page.getByRole("button", { name: "Delete post" }).isVisible()))
      await page.getByText("Edit or delete post").click();
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Delete post" }).click();
    await expect(page).toHaveURL("/student");
    expect((await page.request.get(base + images[0])).status()).toBe(404);
    expect((await page.request.get(base + "/photos/" + post)).status()).toBe(
      404,
    );
  } finally {
    await viewer.close();
  }
});

test("cancel a reserved upload and publish a single PNG", async ({ page }) => {
  const author = await account();
  await page
    .context()
    .addCookies([{ name: "tpc-session", value: author.token, url: base }]);
  await page.goto("/student/upload");
  const png = await sharp({
    create: { width: 160, height: 120, channels: 3, background: "#dd5522" },
  })
    .png()
    .toBuffer();
  const input = page.getByLabel("Photographs");
  const invalid = {
    name: "synthetic.png",
    mimeType: "image/png",
    buffer: Buffer.from("not a photograph"),
  };
  await input.setInputFiles(invalid);
  await expect(page.locator(".photo-upload").getByRole("alert")).toContainText(
    "Choose still JPEG, PNG or WebP",
  );
  await expect(page.locator(".photo-previews img")).toHaveCount(0);
  await input.setInputFiles(Array.from({ length: 6 }, () => invalid));
  await expect(page.locator(".photo-upload").getByRole("alert")).toContainText(
    "Choose one to five photographs",
  );
  await expect(page.locator(".photo-previews img")).toHaveCount(0);
  const path = "**/api/photography/upload/**";
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    path,
    async (route) => {
      await gate;
      await route.abort().catch(() => {});
    },
    { times: 1 },
  );
  const select = async (caption: string) => {
    await page.getByLabel("Photographs").setInputFiles({
      name: "synthetic.png",
      mimeType: "image/png",
      buffer: png,
    });
    await page.getByLabel("Caption").fill(caption);
  };
  await select("Cancelled fixture");
  const [upload] = await Promise.all([
    page.waitForRequest(
      (r) => r.method() === "PUT" && r.url().includes("/photography/upload/"),
    ),
    page.getByRole("button", { name: "Publish photographs" }).click(),
  ]);
  const [, post, image] = new URL(upload.url()).pathname.match(
    /\/upload\/([^/]+)\/([^/]+)$/,
  )!;
  try {
    await page.getByRole("button", { name: "Cancel upload" }).click();
    await expect(
      page.getByText("Upload cancelled.", { exact: true }),
    ).toBeVisible();
    expect(
      (await rest("rpc/photo_claim", author.token, { post, image })).status,
    ).toBe(403);
    const quota = database(true);
    await quota.connect();
    try {
      const { rows } = await quota.query(
        "select count(*)::int as slots from public.photo_images where post_id=$1",
        [post],
      );
      expect(rows[0].slots).toBe(0);
    } finally {
      await quota.end();
    }
  } finally {
    release();
  }
  await select("Single PNG fixture");
  await page.getByRole("button", { name: "Publish photographs" }).click();
  await expect(
    page.getByRole("heading", { name: "Single PNG fixture" }),
  ).toBeVisible();
  await expect(page.locator(".photo-image img")).toHaveCount(1);
  expect(
    (
      await rest("rpc/photo_delete", author.token, {
        post: page.url().split("/").at(-1),
      })
    ).ok,
  ).toBe(true);
});

test("malformed and oversized-decoded files are rejected and the same lease slot can recover", async ({
  request,
}) => {
  const owner = await account(),
    other = await account();
  const hdr = { origin: base, cookie: "tpc-session=" + owner.token };
  const reserve = async (files: Buffer[]) =>
    request.post(base + "/api/photography", {
      headers: hdr,
      data: {
        operation: randomUUID(),
        sizes: files.map((file) => file.length),
        hashes: files.map((file) =>
          createHash("sha256").update(file).digest("hex"),
        ),
        caption: "Synthetic security fixture",
        category: "other",
        visibility: "public",
        action: "reserve",
      },
    });
  const jpeg = await sharp(await readFile("public/demo/first-light.webp"))
    .withExif({
      IFD0: { Artist: "Synthetic private name" },
      IFD3: {
        GPSLatitudeRef: "N",
        GPSLatitude: "10/1 1/1 1/1",
        GPSLongitudeRef: "E",
        GPSLongitude: "20/1 1/1 1/1",
      },
      IFD2: { ISOSpeedRatings: "200", FNumber: "28/10" },
    })
    .jpeg()
    .toBuffer();
  expect(await exifr.gps(jpeg)).toMatchObject({
    latitude: expect.any(Number),
    longitude: expect.any(Number),
  });
  const reservation = await reserve([jpeg]);
  expect(reservation.ok()).toBe(true);
  const {
    id,
    images: [image],
  } = await reservation.json();
  const upload = base + `/api/photography/upload/${id}/${image.id}`;
  expect(
    (
      await request.put(upload, {
        headers: { ...hdr, cookie: "tpc-session=" + other.token },
        data: jpeg,
      })
    ).status(),
  ).toBe(403);
  for (const buffer of [jpeg.subarray(0, 100), Buffer.alloc(jpeg.length, 65)]) {
    expect(
      (await request.put(upload, { headers: hdr, data: buffer })).status(),
    ).toBe(422);
  }
  expect((await request.get(base + `/media/${image.id}/large`)).status()).toBe(
    404,
  );
  const decoded = await sharp({
    create: { width: 5200, height: 5200, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
  const garbage = Buffer.alloc(jpeg.length, 65);
  const junk = await reserve([garbage]);
  expect(junk.ok()).toBe(true);
  const {
    id: corrupted,
    images: [invalid],
  } = await junk.json();
  const invalidResult = await request.put(
    base + `/api/photography/upload/${corrupted}/${invalid.id}`,
    {
      headers: hdr,
      data: garbage,
    },
  );
  expect(invalidResult.status()).toBe(422);
  expect(await invalidResult.json()).toEqual({
    message: "This file is not a readable photograph.",
  });
  const huge = await reserve([decoded]);
  expect(huge.ok()).toBe(true);
  const {
    id: oversized,
    images: [large],
  } = await huge.json();
  expect(
    (
      await request.put(
        base + `/api/photography/upload/${oversized}/${large.id}`,
        { headers: hdr, data: decoded },
      )
    ).status(),
  ).toBe(422);
  expect(
    (await request.put(upload, { headers: hdr, data: jpeg })).status(),
  ).toBe(200);
  expect(
    (await request.put(upload, { headers: hdr, data: jpeg })).status(),
  ).toBe(200);
  expect((await request.get(base + `/media/${image.id}/large`)).status()).toBe(
    404,
  );
  expect(
    (
      await request.post(base + "/api/photography", {
        headers: hdr,
        data: { id, action: "publish" },
      })
    ).ok(),
  ).toBe(true);
  for (const variant of ["small", "medium", "large"]) {
    const response = await request.get(base + `/media/${image.id}/${variant}`);
    expect(response.status()).toBe(200);
    const output = await sharp(await response.body()).metadata();
    expect(output.exif).toBeUndefined();
    expect(output.iptc).toBeUndefined();
    expect(output.format).toBe("webp");
  }
  const feed = await rest("rpc/photo_feed", owner.token, { post_filter: id });
  expect(feed.ok).toBe(true);
  const [published] = await feed.json();
  expect(published.images[0].metadata).toEqual({ ISO: 200, FNumber: 2.8 });
  const scopes = ["small", "medium", "large"];
  const edit = async (visibility: string) =>
    expect(
      (
        await request.post(base + "/api/photography", {
          headers: hdr,
          data: {
            id,
            action: "edit",
            caption: "Synthetic security fixture",
            category: "other",
            visibility,
          },
        })
      ).ok(),
    ).toBe(true);
  const checkMedia = async (
    expected: number,
    width: number,
    authorizedCampus = false,
  ) => {
    for (const variant of scopes) {
      const path = `/media/${image.id}/${variant}`;
      for (const suffix of ["", `?fresh=${width}`]) {
        const direct = await request.get(base + path + suffix);
        expect(direct.status()).toBe(expected);
        expect(direct.headers()["cache-control"]).toMatch(/private.*no-store/);
        if (expected === 404) expect(await direct.body()).toHaveLength(0);
      }
      if (authorizedCampus) {
        const member = await request.get(base + path, {
          headers: { cookie: "tpc-session=" + other.token },
        });
        expect(member.status()).toBe(200);
        expect(member.headers()["cache-control"]).toMatch(/private.*no-store/);
      }
      for (const size of new Set([384, width])) {
        const optimized = await request.get(
          base + `/_next/image?url=${encodeURIComponent(path)}&w=${size}&q=75`,
        );
        expect(optimized.status()).toBe(404);
        expect(optimized.headers()["content-type"]).not.toMatch(/^image\//);
      }
    }
  };
  await checkMedia(200, 384);
  await edit("campus");
  await checkMedia(404, 640, true);
  await edit("public");
  await checkMedia(200, 384);
  await edit("private");
  await checkMedia(404, 750);
  await edit("public");
  const db = database(true);
  await db.connect();
  try {
    await db.query("update public.members set status='suspended' where id=$1", [
      owner.id,
    ]);
    await checkMedia(404, 828);
  } finally {
    await db.query("update public.members set status='active' where id=$1", [
      owner.id,
    ]);
    await db.end();
  }
  await checkMedia(200, 384);
  const staleSession = await request.post(base + "/api/photography", {
    headers: hdr,
    data: { id, action: "delete" },
  });
  expect(staleSession.status()).toBe(401);
  const restored = await identity(owner.email);
  expect(restored.id).toBe(owner.id);
  for (const post of [id, oversized, corrupted])
    expect(
      (
        await request.post(base + "/api/photography", {
          headers: { ...hdr, cookie: "tpc-session=" + restored.token },
          data: { id: post, action: "delete" },
        })
      ).ok(),
    ).toBe(true);
  await checkMedia(404, 1080);
});
