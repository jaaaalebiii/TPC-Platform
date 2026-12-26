import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { asAdmin } from "./session";
import { expectations } from "../tests/acceptance";

test("each documented route has its own content, headings, navigation and accessible layout", async ({
  page,
  isMobile,
}) => {
  test.setTimeout(180000);
  const writes: string[] = [];
  page.on("request", (r) => {
    if (!["HEAD", "GET", "OPTIONS"].includes(r.method())) writes.push(r.url());
  });
  for (const [path, area, label, content] of expectations) {
    await test.step(path, async () => {
      if (path === "/student") await asAdmin(page);
      expect((await page.goto(path))?.status()).toBe(200);
      await expect(page.locator("h1")).toHaveCount(1);
      await expect(
        page.getByRole("heading", { level: 1 }),
      ).toHaveAccessibleName(
        path === "/"
          ? "Every frame tells a story."
          : path === "/student/profile"
            ? "Synthetic photographer"
            : path === "/about"
              ? "More than photographs. A way of seeing."
                : path === "/members"
                  ? "The people behind the lens."
              : label,
      );
      await expect(page.locator("main")).toContainText(content);
      await expect(page.getByText(/Synthetic data/)).toBeVisible();
      if (path === "/sign-in")
        await expect(page.getByLabel("Institutional email")).toBeVisible();
      else if (path === "/student/profile")
        await expect(
          page.getByRole("link", { name: "Edit profile and picture" }),
        ).toBeVisible();
      else if (path === "/admin/members")
        await expect(
          page.getByRole("button", { name: "Update member" }).first(),
        ).toBeVisible();
      else if (path === "/student/upload")
        await expect(page.getByLabel("Photographs")).toBeVisible();
      else if (path === "/admin/contests") {
        await expect(
          page.getByText("Create a competition", { exact: true }),
        ).toBeVisible();
        await page.getByText("Create a competition", { exact: true }).click();
        await expect(page.getByLabel("Use blind judging")).toBeChecked();
      } else if (path === "/admin") {
        await page.getByText("Edit club information", { exact: true }).click();
        await expect(
          page.getByRole("button", { name: "Save club information" }),
        ).toBeVisible();
      } else if (path === "/admin/announcements")
        await expect(
          page.getByRole("button", { name: "Create announcement" }),
        ).toBeVisible();
      else if (path === "/admin/features")
        await expect(
          page.getByRole("button", { name: "Save selection" }),
        ).toBeVisible();
      else if (path === "/admin/events") {
        await page.getByText("Create an event", { exact: true }).click();
        await expect(
          page.getByRole("button", { name: "Create draft" }),
        ).toBeVisible();
      } else if (path !== "/admin/moderation")
        await expect(page.locator("form,input,textarea")).toHaveCount(0);
      if (path === "/student/profile") {
        await expect(page.locator("main")).toContainText("Student community /");
        await expect(page.getByRole("heading", { name: "Synthetic photographer" })).toBeVisible();
        await expect(page.getByRole("heading", { name: "Your portfolio" })).toBeVisible();
      } else if (path === "/admin/members")
        await expect(page.locator("main .tag")).toContainText(area);
      else if (path === "/sign-in")
        await expect(page.locator("main .tag")).toHaveText(
          /Institutional access/,
        );
      else if (path === "/about") {
        await expect(
          page.getByRole("link", { name: "Explore photographs" }),
        ).toBeVisible();
        await expect(
          page.getByRole("heading", { name: "Life through our lenses." }),
        ).toBeVisible();
        await expect(
          page.getByRole("heading", { name: "Made by many eyes." }),
        ).toBeVisible();
        await expect(
          page.getByRole("link", { name: "Meet the collective" }),
        ).toHaveAttribute("href", "/members");
      } else if (path === "/members") {
        await expect(page.getByTestId("member-tile")).toHaveCount(3);
        await expect(page.getByText("Portrait pending approval")).toHaveCount(3);
        await expect(page.getByRole("link", { name: /Instagram for/ })).toHaveCount(0);
        await expect(page.locator('a[href^="/people/"]')).toHaveCount(0);
        expect(await page.locator("main").innerText()).not.toMatch(/@sitpune\.edu\.in/i);
      } else if (path === "/explore") {
        // M8 replaced the old route badge with a publication-style masthead.
        await expect(
          page.getByText("The public collection", { exact: true }),
        ).toBeVisible();
        await expect(
          page.getByText("Photographs members have chosen to share publicly."),
        ).toBeVisible();
      } else if (path !== "/")
        await expect(page.locator("main .tag")).toContainText(
          area +
            (["/student", "/student/upload"].includes(path)
              ? " · Photography"
              : path.endsWith("/contests")
                ? " · Contests"
                : path.endsWith("/events")
                  ? " · Events"
                  : [
                        "/admin/announcements",
                        "/admin/features",
                        "/admin/moderation",
                      ].includes(path)
                    ? " · Administration"
                    : " · Synthetic preview"),
        );
      await page.evaluate(() => document.fonts.ready);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect
        .soft(
          violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
          path,
        )
        .toEqual([]);
      if (isMobile && area !== "Student community")
        await page.getByRole("button", { name: "Menu" }).press("Enter");
      const nav = page.getByRole("navigation", { name: area });
      await expect(nav.locator('a[aria-current="page"]')).toHaveAccessibleName(
        label,
      );
      expect(
        await nav
          .locator("a")
          .evaluateAll((nodes) =>
            nodes.every((n) => n.clientWidth >= 44 && n.clientHeight >= 44),
          ),
      ).toBe(true);
    });
  }
  expect(writes).toEqual([]);
});
test("all menu destinations can be reached using Enter", async ({
  page,
  isMobile,
}) => {
  for (const [path, area, label] of expectations) {
    if (path === "/student") await asAdmin(page);
    const start =
      area === "Public site"
        ? "/about"
        : area === "Student community"
          ? "/student/profile"
          : "/admin/members";
    await page.goto(
      start === path ? path.slice(0, path.lastIndexOf("/")) || "/" : start,
    );
    if (isMobile && area !== "Student community")
      await page.getByRole("button", { name: "Menu" }).press("Enter");
    await page
      .getByRole("navigation", { name: area })
      .getByRole("link", { name: label, exact: true })
      .press("Enter");
    await expect(page).toHaveURL(path);
  }
});
test("category identities survive Back and invalid categories default to All", async ({
  page,
}) => {
  await asAdmin(page);
  await page.goto("/student?category=__proto__");
  const allCategory = page.getByRole("link", { name: "All", exact: true });
  await expect(allCategory).toHaveAttribute("aria-current", "true");
  await expect.poll(() => page.locator("figure").count()).toBeGreaterThan(0);
  await page.getByRole("link", { name: /^street$/i }).press("Enter");
  await expect(page).toHaveURL("/student?category=street");
  const streetCards = page.locator("figure");
  await expect.poll(() => streetCards.count()).toBeGreaterThan(0);
  const streetTitles = (await streetCards.locator("figcaption > a").allTextContents()).map((title) => title.trim());
  const streetMetadata = await streetCards.locator("figcaption small").allTextContents();
  expect(streetTitles.length).toBeGreaterThan(0);
  expect(streetMetadata.length).toBeGreaterThan(0);
  expect(streetMetadata.every((metadata) => metadata.toLowerCase().includes("street"))).toBe(true);
  await page.getByRole("link", { name: "Events" }).press("Enter");
  await expect(page).toHaveURL("/student/events");
  await page.goBack();
  await expect(page).toHaveURL("/student?category=street");
  await expect(
    page
      .getByRole("link", { name: /^street$/i })
      .and(page.locator('[aria-current="true"]')),
  ).toBeVisible();
  await expect.poll(() => page.locator("figure").count()).toBeGreaterThan(0);
  expect(
    (await page.locator("figure figcaption small").allTextContents()).every((metadata) =>
      metadata.toLowerCase().includes("street"),
    ),
  ).toBe(true);
  await page.goForward();
  await expect(page).toHaveURL("/student/events");
});
