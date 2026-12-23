import { expect, test } from "vitest";
import { byCategory, photos } from "../src/fixtures/demo";
import { expectations } from "./acceptance";
import { links, areas } from "../src/routes";
test("filters without mutating the catalogue", () => {
  const before = structuredClone(photos);
  expect(byCategory("Street").map((p) => p.slug)).toEqual([
    "crossing",
    "last-bus",
  ]);
  expect(byCategory("__proto__")).toEqual([]);
  expect(photos).toEqual(before);
  expect(byCategory("All")).toHaveLength(4);
  expect(new Set(photos.map((p) => p.slug)).size).toBe(photos.length);
});
test("all navigation targets are distinct local paths", () => {
  const pages = Object.values(links).flat();
  expect(new Set(pages.map((p) => p.href)).size).toBe(19);
  expect(pages.map((p) => p.href)).toContain("/members");
  for (const page of pages) expect(page.href).toMatch(/^\/(?:[a-z-]+\/?)*$/);
});

test("navigation matches documented areas and labels independent of ordering", () => {
  expect(areas.public.href).toBe("/");
  expect(areas.student.href).toBe("/student");
  expect(areas.admin.href).toBe("/admin");
  for (const [path, area, label] of expectations) {
    const group = Object.entries(areas).find(
      ([, entry]) => entry.label === area,
    );
    expect(group).toBeDefined();
    expect(links[group![0] as keyof typeof links]).toContainEqual(
      expect.objectContaining({ href: path, label }),
    );
  }
});
