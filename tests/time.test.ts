import { describe, expect, it } from "vitest";
import { formatIST, fromISTInput, toISTInput } from "../src/time";

describe("IST display and form boundaries", () => {
  it("converts midnight and edit values without the host timezone", () => {
    expect(fromISTInput("2026-12-22T00:05")).toBe("2026-12-21T18:35:00.000Z");
    expect(toISTInput("2026-12-21T18:35:00.000Z")).toBe("2026-12-22T00:05");
    expect(formatIST("2026-12-21T18:35:00.000Z")).toContain("IST");
  });
  it("rejects impossible or ambiguous form input", () => {
    for (const input of ["2026-02-30T10:00", "2026-13-01T10:00", "2026-01-01T24:00", "2026-01-01T10:00Z", "garbage"])
      expect(() => fromISTInput(input)).toThrow();
  });
});
