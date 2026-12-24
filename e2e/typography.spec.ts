import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("public typography loads and fits on home, about, and members", async ({
  page,
}, testInfo) => {
  const routes = ["/", "/about", "/members"];
  const viewports = [
    { width: 375, height: 812 },
    { width: 768, height: 1024 },
    { width: 1440, height: 900 },
  ];

  for (const route of routes) {
    for (const viewport of viewports) {
      await page.setViewportSize(viewport);
      await page.goto(route);
      await page.evaluate(() => document.fonts.ready);

      const typography = await page.evaluate(() => {
        const html = getComputedStyle(document.documentElement);
        const body = getComputedStyle(document.body);
        const heading = document.querySelector("h1");
        if (!heading) throw new Error("Public page is missing its main heading");
        const displayFamily = html.getPropertyValue("--font-tpc-display").trim();
        const bodyFamily = html.getPropertyValue("--font-tpc-body").trim();
        const editorialFamily = html.getPropertyValue("--font-tpc-editorial").trim();
        const metadataFamily = html.getPropertyValue("--font-tpc-meta").trim();
        const displayName = displayFamily.split(",")[0]?.replaceAll('"', "").trim() ?? "";
        const bodyName = bodyFamily.split(",")[0]?.replaceAll('"', "").trim() ?? "";
        const editorialName = editorialFamily.split(",")[0]?.replaceAll('"', "").trim() ?? "";
        const metadataName = metadataFamily.split(",")[0]?.replaceAll('"', "").trim() ?? "";
        const displayFont = getComputedStyle(heading).fontFamily;
        const bodyFont = body.fontFamily;
        return {
          displayLoaded: document.fonts.check(`600 24px "${displayName}"`),
          bodyLoaded: document.fonts.check(`400 16px "${bodyName}"`),
          editorialLoaded: document.fonts.check(`500 18px "${editorialName}"`),
          metadataLoaded: document.fonts.check(`400 12px "${metadataName}"`),
          displayFont,
          bodyFont,
          displayName,
          bodyName,
          loadedFaces: [...document.fonts].map((font) => ({
            family: font.family,
            weight: font.weight,
            status: font.status,
          })),
          headingWidth: heading.getBoundingClientRect().width,
          headingScrollWidth: heading.scrollWidth,
          pageWidth: document.documentElement.scrollWidth,
          viewportWidth: window.innerWidth,
          cls: performance.getEntriesByType("layout-shift").reduce(
            (total, entry) =>
              total + ((entry as PerformanceEntry & { value?: number }).value ?? 0),
            0,
          ),
        };
      });

      expect(
        typography.displayLoaded,
        `${route} display font: ${JSON.stringify(typography)}`,
      ).toBe(true);
      expect(
        typography.bodyLoaded,
        `${route} body font: ${JSON.stringify(typography)}`,
      ).toBe(true);
      expect(typography.metadataLoaded, `${route} metadata font`).toBe(true);
      if (route !== "/members") {
        expect(typography.editorialLoaded, `${route} editorial font`).toBe(true);
      }
      expect(typography.displayFont).toContain(typography.displayName);
      expect(typography.bodyFont).toContain(typography.bodyName);
      expect(typography.headingWidth).toBeGreaterThan(0);
      expect(
        typography.headingScrollWidth,
        `${route} ${viewport.width}px heading fit: ${JSON.stringify(typography)}`,
      ).toBeLessThanOrEqual(typography.headingWidth + 1);
      expect(typography.pageWidth).toBeLessThanOrEqual(typography.viewportWidth);
      expect(typography.cls, `${route} ${viewport.width}px CLS`).toBeLessThan(0.1);

      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(
        violations.map(({ id, nodes }) => [
          id,
          nodes.map(({ target, failureSummary }) => ({ target, failureSummary })),
        ]),
        `${route} ${viewport.width}px accessibility`,
      ).toEqual([]);

      await page.screenshot({
        path: testInfo.outputPath(
          `typography-${route === "/" ? "home" : route.slice(1)}-${viewport.width}.png`,
        ),
        fullPage: true,
      });
    }
  }
});
