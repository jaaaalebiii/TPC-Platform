import { describe, expect, it } from "vitest";
import { avatarCrop, avatarLimit } from "../src/avatar";

describe("profile picture crop limits", () => {
  it("uses a centered square by default and permits bounded repositioning", () => {
    expect(avatarCrop(800, 400, 0.5, 0.5, 1)).toEqual({ left: 200, top: 0, width: 400, height: 400 });
    expect(avatarCrop(800, 400, 1, 0, 2)).toEqual({ left: 600, top: 0, width: 200, height: 200 });
    expect(avatarLimit).toBe(5_242_880);
  });
  it("rejects unbounded resource or crop inputs", () => {
    for (const args of [[12000, 100, .5, .5, 1], [100, 100, -1, .5, 1], [100, 100, .5, .5, 4], [100, 100, NaN, .5, 1]])
      expect(() => avatarCrop(...args as [number,number,number,number,number])).toThrow();
  });
});
