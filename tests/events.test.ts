import { describe, expect, it } from "vitest";
import { csvCell } from "../src/events";

describe("attendee CSV cells", () => {
  it("escapes embedded separators, quotes and newlines", () => {
    expect(csvCell('Name, "Photo"\nNext')).toBe('"Name, ""Photo""\nNext"');
    expect(csvCell(null)).toBe('""');
  });
  it("prevents spreadsheet formula interpretation", () => {
    for (const value of [
      "=1+1",
      " +SUM(A1)",
      "-1",
      "@SUM(A1)",
      "\tformula",
      "\rformula",
    ])
      expect(csvCell(value)).toBe("\"'" + value + '"');
    expect(csvCell("TPC Member")).toBe('"TPC Member"');
  });
});
