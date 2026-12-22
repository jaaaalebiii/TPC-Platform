import { describe, expect, it } from "vitest";
import { serviceEndpoint, serviceHeaders } from "../src/service-endpoints";

describe("server-only service endpoints", () => {
  it("keeps isolated local defaults and preserves RPC paths", () => {
    expect(serviceEndpoint("auth", "user", {})).toBe("http://127.0.0.1:55431/user");
    expect(serviceEndpoint("data", "rpc/event_view", {})).toBe("http://127.0.0.1:55433/rpc/event_view");
  });
  it("requires explicit HTTPS services for a nonlocal application", () => {
    const hosted = { TPC_APP_ORIGIN: "https://club.example.invalid" };
    expect(() => serviceEndpoint("auth", "user", hosted)).toThrow(/requires configured/);
    expect(serviceEndpoint("auth", "user", { ...hosted, TPC_AUTH_URL: "https://id.example.invalid/auth/v1" }))
      .toBe("https://id.example.invalid/auth/v1/user");
    expect(serviceEndpoint("data", "rpc/event_view", { ...hosted, TPC_DATA_URL: "https://api.example.invalid/rest/v1/" }))
      .toBe("https://api.example.invalid/rest/v1/rpc/event_view");
  });
  it("rejects remote cleartext, embedded credentials and URL suffixes", () => {
    for (const value of [
      "http://id.example.invalid",
      "https://user:password@id.example.invalid",
      "https://id.example.invalid/?key=secret",
      "https://id.example.invalid/#fragment",
      "file:///tmp/socket",
    ]) {
      expect(() => serviceEndpoint("auth", "user", { TPC_AUTH_URL: value })).toThrow();
    }
  });
  it("uses the hosted gateway and a publishable key beside the user bearer token", () => {
    const hosted = { TPC_SUPABASE_URL: "https://project.supabase.co/", TPC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test", TPC_APP_ORIGIN: "https://club.example.invalid" };
    expect(serviceEndpoint("auth", "otp", hosted)).toBe("https://project.supabase.co/auth/v1/otp");
    expect(serviceEndpoint("data", "rpc/own_profile", hosted)).toBe("https://project.supabase.co/rest/v1/rpc/own_profile");
    expect(serviceHeaders(hosted)).toEqual({ apikey: "sb_publishable_test" });
    expect(() => serviceEndpoint("data", "", { ...hosted, TPC_SUPABASE_URL: "http://project.supabase.co" })).toThrow(/HTTPS/);
    expect(() => serviceEndpoint("data", "", { ...hosted, TPC_SUPABASE_PUBLISHABLE_KEY: undefined })).toThrow(/publishable/);
    expect(() => serviceEndpoint("data", "", { ...hosted, TPC_SUPABASE_PUBLISHABLE_KEY: "sb_secret_not-public" })).toThrow(/publishable/);
    const anon = ["header", btoa(JSON.stringify({ role: "anon" })).replace(/=/g, ""), "signature"].join(".");
    expect(serviceEndpoint("auth", "user", { ...hosted, TPC_SUPABASE_PUBLISHABLE_KEY: anon })).toBe("https://project.supabase.co/auth/v1/user");
  });
});
