import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { identity, rest } from "../scripts/synthetic.mjs";

const base = "http://127.0.0.1:3100";

async function accessible(page: Page) {
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);
  const violations = (await new AxeBuilder({ page }).analyze()).violations;
  expect(violations.map((violation) => ({
    id: violation.id,
    nodes: violation.nodes.map((node) => ({ target: node.target, summary: node.failureSummary })),
  }))).toEqual([]);
}

test("public and owner profiles keep empty portfolios, avatar fallback, and edit navigation responsive", async ({
  page,
}, testInfo) => {
  const user = await identity();
  const username = "profile_" + user.id.slice(0, 8);
  const profile = await rest("profiles", user.token, {
    username,
    display_name: "Synthetic Profile Preview",
    bio: "A local browser-test biography.",
    interests: "Street photography and natural light.",
    instagram: "synthetic_preview",
    website: "https://example.org/tpc-preview",
    visibility: "public",
  });
  expect(profile.ok).toBe(true);
  const missingAvatar = await page.request.get(
    `${base}/avatar/${username}/medium`,
  );
  expect(missingAvatar.status()).toBe(404);

  for (const viewport of [
    { width: 375, height: 812 },
    { width: 768, height: 1024 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto(`/people/${username}`);
    await expect(
      page.getByRole("heading", { level: 1, name: "Synthetic Profile Preview" }),
    ).toBeVisible();
    await expect(page.getByText("@" + username, { exact: true })).toBeVisible();
    await expect(page.getByText("A local browser-test biography.")).toBeVisible();
    await expect(page.getByText("Street photography and natural light.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Instagram" })).toHaveAttribute(
      "href",
      "https://www.instagram.com/synthetic_preview/",
    );
    await expect(page.getByRole("link", { name: "Website" })).toHaveAttribute(
      "href",
      "https://example.org/tpc-preview",
    );
    await expect(page.getByTestId("profile-avatar")).toHaveText("SP");
    await expect(page.getByRole("status")).toContainText(
      "No photographs in this portfolio yet.",
    );
    await expect(page.getByText(user.email, { exact: true })).toHaveCount(0);
    await accessible(page);
    await page.screenshot({
      path: testInfo.outputPath(`public-profile-${viewport.width}.png`),
      fullPage: true,
    });
  }

  await page.context().addCookies([
    { name: "tpc-session", value: user.token, url: base },
  ]);
  for (const viewport of [
    { width: 375, height: 812 },
    { width: 768, height: 1024 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto("/student/profile");
    await expect(
      page.getByRole("heading", { level: 1, name: "Synthetic Profile Preview" }),
    ).toBeVisible();
    await expect(page.getByText("Public profile", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Edit profile and picture" })).toHaveAttribute(
      "href",
      "/student/profile/edit",
    );
    await expect(page.getByRole("status")).toContainText(
      "No photographs in this portfolio yet.",
    );
    await accessible(page);
    await page.screenshot({
      path: testInfo.outputPath(`owner-profile-${viewport.width}.png`),
      fullPage: true,
    });

    await page.getByRole("link", { name: "Edit profile and picture" }).click();
    await expect(page).toHaveURL("/student/profile/edit");
    await expect(page.getByRole("heading", { level: 1, name: "Edit profile" })).toBeVisible();
    await expect(page.getByLabel("Who can see your profile?")).toHaveValue("public");
    await expect(page.getByRole("button", { name: "Upload photo" })).toBeVisible();
    await accessible(page);
    await page.screenshot({
      path: testInfo.outputPath(`owner-profile-edit-${viewport.width}.png`),
      fullPage: true,
    });
  }

  const website = page.getByLabel("Social or portfolio URL");
  await website.fill("http://example.org/not-https");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.locator("form.identity [role=alert]")).toContainText("Use an HTTPS link");
  await expect(website).toHaveValue("http://example.org/not-https");
  await website.fill("https://example.org/tpc-preview");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.locator("form.identity [role=status]")).toHaveText("Profile saved.");
});

test("first profile setup keeps the form usable and completes through the existing action", async ({
  page,
}, testInfo) => {
  const user = await identity();
  await page.context().addCookies([
    { name: "tpc-session", value: user.token, url: base },
  ]);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/student/profile");
  await expect(page.getByRole("heading", { name: "Create your profile" })).toBeVisible();
  await expect(page.getByText("TPC / OPEN FRAME", { exact: true })).toBeVisible();
  expect((await page.request.get(`${base}/api/local-design-reference/05`)).status()).toBe(404);
  await expect(page.locator("audio")).toHaveCount(0);
  const viewfinder = page.locator("[data-onboarding-viewfinder]");
  const typedPhrase = page.locator("[class*=typedPhrase]");
  const fallback = page.locator("[class*=onboardingFallback]");
  await expect(viewfinder).toHaveAttribute("data-observed", "true");
  await expect(viewfinder).toHaveAttribute("data-visible", "true");
  await expect(page.locator("[class*=srOnly]")).toHaveText("Your story starts here.");
  const startCount = await typedPhrase.evaluate((element) => element.textContent?.length ?? 0);
  expect(startCount).toBeLessThan("Your story starts here.".length);
  await page.screenshot({
    path: testInfo.outputPath("profile-motion-start.png"),
    fullPage: true,
  });
  const startScale = await fallback.evaluate((element) => new DOMMatrixReadOnly(getComputedStyle(element).transform).a);
  await page.waitForTimeout(420);
  const middleScale = await fallback.evaluate((element) => new DOMMatrixReadOnly(getComputedStyle(element).transform).a);
  const middleCount = await typedPhrase.evaluate((element) => element.textContent?.length ?? 0);
  expect(middleCount).toBeGreaterThan(startCount);
  expect(middleCount).toBeLessThan("Your story starts here.".length);
  expect(middleScale).toBeLessThan(startScale);
  expect(middleScale).toBeGreaterThan(1);
  await page.screenshot({
    path: testInfo.outputPath("profile-motion-progress.png"),
    fullPage: true,
  });
  const heightAtStart = await viewfinder.evaluate((element) => element.getBoundingClientRect().height);
  await page.getByLabel("Username").fill("typing_test");
  await page.waitForTimeout(300);
  const afterInputCount = await typedPhrase.evaluate((element) => element.textContent?.length ?? 0);
  expect(afterInputCount).toBeGreaterThan(middleCount);
  await expect.poll(
    () => typedPhrase.evaluate((element) => element.textContent?.length ?? 0),
    { timeout: 3000 },
  ).toBe("Your story starts here.".length);
  const settledScale = await fallback.evaluate((element) => new DOMMatrixReadOnly(getComputedStyle(element).transform).a);
  const heightAfterTyping = await viewfinder.evaluate((element) => element.getBoundingClientRect().height);
  expect(Math.abs(settledScale - 1)).toBeLessThan(0.002);
  expect(heightAfterTyping).toBe(heightAtStart);
  await page.screenshot({
    path: testInfo.outputPath("profile-motion-settled.png"),
    fullPage: true,
  });

  for (const viewport of [
    { width: 375, height: 812 },
    { width: 768, height: 1024 },
  ]) {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.setViewportSize(viewport);
    await page.reload();
    await expect(viewfinder).toHaveAttribute("data-observed", "true");
    const initiallyInView = await viewfinder.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return rect.top < window.innerHeight && rect.bottom > 0;
    });
    if (initiallyInView) {
      await expect(viewfinder).toHaveAttribute("data-visible", "true");
    } else {
      await expect(viewfinder).toHaveAttribute("data-visible", "false");
      expect(await typedPhrase.evaluate((element) => getComputedStyle(element).visibility)).toBe("hidden");
      await viewfinder.scrollIntoViewIfNeeded();
    }
    await expect(viewfinder).toHaveAttribute("data-visible", "true");
    await expect.poll(
      () => typedPhrase.evaluate((element) => element.textContent?.length ?? 0),
      { timeout: 1000 },
    ).toBeGreaterThan(0);
    await expect.poll(
      () => typedPhrase.evaluate((element) => element.textContent?.length ?? 0),
      { timeout: 4500 },
    ).toBe("Your story starts here.".length);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath(`profile-onboarding-${viewport.width}.png`),
      fullPage: true,
    });
  }

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.reload();
  await expect(page.getByRole("heading", { name: "Create your profile" })).toBeVisible();
  await expect(viewfinder).toHaveAttribute("data-visible", "false");
  expect(await typedPhrase.textContent()).toBe("Your story starts here.");
  expect(await fallback.evaluate((element) => getComputedStyle(element).animationName)).toBe("none");
  await accessible(page);

  const username = page.getByLabel("Username");
  await page.getByRole("button", { name: "Create profile" }).click();
  await expect(username).toHaveJSProperty("validity.valid", false);
  const handle = `journey_${user.id.slice(0, 8)}`;
  await username.fill(handle);
  await page.getByLabel("Display name").fill("Synthetic Journey");
  await page.getByRole("button", { name: "Create profile" }).click();
  await expect(page).toHaveURL("/student", { timeout: 10000 });
});
