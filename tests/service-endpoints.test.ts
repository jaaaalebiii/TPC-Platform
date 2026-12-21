import { describe, expect, it } from "vitest";
import { serviceEndpoint } from "../src/service-endpoints";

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
});
