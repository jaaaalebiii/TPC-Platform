import { expect, test } from "vitest";
import { institutional, parseProfile } from "../src/identity";
test("only the exact institution is eligible", () => {
  expect(institutional(" Alice.Sen+test@SITPUNE.EDU.IN ")).toBe(
    "alice.sen+test@sitpune.edu.in",
  );
  for (const input of [
    "a@sub.sitpune.edu.in",
    "a@sitpune.edu.in.",
    "a@sitpune.edu.in.attacker.org",
    "@sitpune.edu.in",
    "a..b@sitpune.edu.in",
    "a@b@sitpune.edu.in",
    "a@ѕitpune.edu.in",
    "a\nBcc:x@sitpune.edu.in",
  ])
    expect(institutional(input)).toBeNull();
});
test("profile validation allows only bounded fields and safe social links", () => {
  const form = new FormData();
  for (const [key, value] of Object.entries({
    username: "Sample_1",
    display_name: "Synthetic",
    website: "https://example.org/p/1",
    instagram: "@sample",
    visibility: "campus",
    role: "president",
  }))
    form.set(key, value);
  expect(parseProfile(form)).toEqual({
    username: "sample_1",
    display_name: "Synthetic",
    instagram: "sample",
    website: "https://example.org/p/1",
    interests: "",
    bio: "",
    visibility: "campus",
  });
  for (const [key, value] of [
    ["username", "ab"],
    ["website", "https://user:pass@example.org"],
    ["website", "javascript:alert(1)"],
    ["website", "http://example.org"],
    ["website", "https://localhost"],
    ["bio", "a".repeat(501)],
    ["instagram", "../a"],
    ["visibility", "unknown"],
  ] as const) {
    const original = form.get(key);
    form.set(key, value);
    expect(typeof parseProfile(form)).toBe("string");
    form.set(key, String(original ?? ""));
  }
});
