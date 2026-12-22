import { describe, expect, it } from "vitest";
import { betaAllowed } from "../src/beta";

describe("hosted beta allowlist", () => {
  const config = { TPC_SUPABASE_URL: "https://project.supabase.co", TPC_BETA_EMAILS: "one@sitpune.edu.in,two@sitpune.edu.in,three@sitpune.edu.in" };
  it("requires three distinct approved institutional emails", () => {
    expect(betaAllowed("one@sitpune.edu.in", config)).toBe(true);
    expect(betaAllowed("outside@sitpune.edu.in", config)).toBe(false);
    expect(() => betaAllowed("one@sitpune.edu.in", { ...config, TPC_BETA_EMAILS: "one@sitpune.edu.in" })).toThrow(/exactly three/);
    expect(() => betaAllowed("one@sitpune.edu.in", { ...config, TPC_BETA_EMAILS: "one@sitpune.edu.in,one@sitpune.edu.in,three@sitpune.edu.in" })).toThrow(/exactly three/);
  });
  it("does not change isolated local eligibility", () => {
    expect(betaAllowed("synthetic@sitpune.edu.in", {})).toBe(true);
  });
});
