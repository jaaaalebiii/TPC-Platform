import { expect, test } from "vitest";
import {
  checkedSizes,
  description,
  imageLimit,
  isUuid,
} from "../src/photography";
test("validate bounded selections and description without trusting client file types", () => {
  expect(checkedSizes(Array(5).fill(imageLimit))).toBe(true);
  for (const value of [
    [],
    Array(6).fill(1),
    [imageLimit + 1],
    [0],
    [-1],
    [1.1],
    ["1"],
    null,
  ])
    expect(checkedSizes(value)).toBe(false);
  expect(description("  First light  ", "landscape", "campus")).toEqual({
    caption: "First light",
    category: "landscape",
    visibility: "campus",
  });
  for (const value of ["", " ".repeat(2), "a".repeat(1201)])
    expect(description(value, "landscape", "campus")).toBeNull();
  expect(description("valid", "__proto__", "campus")).toBeNull();
  expect(description("valid", "street", "unlisted")).toBeNull();
  expect(isUuid("../../test.json")).toBe(false);
});
