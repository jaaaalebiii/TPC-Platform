import test from "node:test";
import assert from "node:assert/strict";
import { createCloudObjects, bucket } from "../src/server/cloud-objects.mjs";

const jwt = [Buffer.from(JSON.stringify({ alg: "HS256" })).toString("base64url"),
  Buffer.from(JSON.stringify({ role: "service_role" })).toString("base64url"), "signature"].join(".");
test("private cloud objects keep immutable names, server credentials and cleanup pagination", async () => {
  const calls = [];
  const stored = new Map();
  const key = "11111111-1111-1111-1111-111111111111";
  const name = `${key}.small.webp`;
  const adapter = createCloudObjects({ url: "https://project.supabase.co/", key: jwt,
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      assert.equal(init.headers.apikey, jwt);
      assert.equal(init.headers.Authorization, `Bearer ${jwt}`);
      assert.ok(!url.includes("/object/public/"));
      if (url.endsWith(`/list/${bucket}`)) return Response.json([{ name, created_at: "2020-01-01T00:00:00Z" }]);
      if (init.method === "POST") {
        if (stored.has(name)) return Response.json({}, { status: 409 });
        stored.set(name, Buffer.from(init.body)); return Response.json({ Key: name });
      }
      if (init.method === "GET") return stored.has(name) ? new Response(stored.get(name)) : new Response(null, { status: 404 });
      if (init.method === "DELETE") { stored.delete(name); return Response.json({ message: "deleted" }); }
      throw Error("Unexpected method");
    },
  });
  await adapter.put(key, "small", Buffer.from("private image"));
  assert.equal(calls[0].init.headers["x-upsert"], "false");
  assert.equal((await adapter.read(key, "small")).toString(), "private image");
  await assert.rejects(adapter.put(key, "small", Buffer.from("replacement")), /409/);
  assert.deepEqual(await adapter.old(Date.parse("2021-01-01")), [{ key, variant: "small" }]);
  await adapter.remove(key, "small");
  await assert.rejects(adapter.read(key, "small"), /404/);
  await assert.rejects(adapter.put("../escape", "small", Buffer.alloc(1)), /Invalid private/);
});
test("cloud configuration rejects cleartext, URL secrets and non-service keys", () => {
  for (const url of ["http://project.supabase.co/", "https://user:pass@project.supabase.co/", "https://project.supabase.co/path"])
    assert.throws(() => createCloudObjects({ url, key: jwt }), /HTTPS Supabase/);
  assert.throws(() => createCloudObjects({ url: "https://project.supabase.co/", key: "sb_publishable_fake" }), /server-only secret key/);
  const anon = ["header", Buffer.from(JSON.stringify({ role: "anon" })).toString("base64url"), "signature"].join(".");
  assert.throws(() => createCloudObjects({ url: "https://project.supabase.co/", key: anon }), /server-only secret key/);
  assert.doesNotThrow(() => createCloudObjects({ url: "https://project.supabase.co/", key: "sb_secret_12345678901234567890" }));
});
test("modern Supabase secret keys are sent only on the API-key header", async () => {
  let headers;
  const adapter = createCloudObjects({ url: "https://project.supabase.co/", key: "sb_secret_12345678901234567890",
    fetchImpl: async (_url, init) => { headers = init.headers; return Response.json({}); } });
  await adapter.put("11111111-1111-1111-1111-111111111111", "small", Buffer.from("x"));
  assert.equal(headers.apikey, "sb_secret_12345678901234567890");
  assert.equal(headers.Authorization, undefined);
});
test("a partial cloud upload releases its database lease and removes the written variant", async () => {
  const { persistAvatarAttempt } = await import("../src/server/photo-storage.mjs");
  const written = new Set();
  const key = "22222222-2222-2222-2222-222222222222";
  const store = { put: async (_key, variant) => { if (variant === "medium") throw Error("cloud write failed"); written.add(variant); },
    remove: async (_key, variant) => { written.delete(variant); } };
  const calls = [];
  const query = async (sql) => { calls.push(sql); return { rows: sql.includes("photo_unused") ? [{ key }] : [] }; };
  async function* output() { yield { variant: "small", bytes: Buffer.from("a"), width: 128, height: 128 };
    yield { variant: "medium", bytes: Buffer.from("b"), width: 512, height: 512 }; }
  await assert.rejects(persistAvatarAttempt(key, key, output(), { store, query }), /cloud write failed/);
  assert.deepEqual([...written], []);
  assert.ok(calls.some(sql => sql.includes("avatar_release")));
  assert.ok(calls.some(sql => sql.includes("photo_unused")));
});
