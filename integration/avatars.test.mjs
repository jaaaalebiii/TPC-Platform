import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { database } from "../scripts/db.mjs";
import { identity, rest, testAdmin } from "../scripts/synthetic.mjs";

process.env.TPC_MEDIA_TEST = "1";
const { objects, queryWorker, persistAvatarAttempt } = await import("../src/server/photo-storage.mjs");
const rpc = (name, user, body) => rest("rpc/" + name, user?.token, body);
const read = async (response) => {
  const result = await response;
  assert.ok(result.ok, result.status + " " + (result.ok ? "" : await result.text()));
  return result.json();
};

test("avatar ownership, visibility, moderation, replacement and cleanup", async (t) => {
  const db = database(true);
  await db.connect();
  t.after(() => db.end());
  const admin = await testAdmin();
  const owner = await identity(), outsider = await identity();
  const username = "av_" + owner.id.slice(0, 8);
  for (const [actor, name] of [[owner, username], [outsider, "av_" + outsider.id.slice(0, 8)]])
    assert.ok((await rest("profiles", actor.token, {
      username: name, display_name: "Synthetic avatar owner", visibility: "private",
    })).ok);
  const claim = (actor) => rpc("avatar_claim", actor, {
    source_bytes: 1000, source_hash: "a".repeat(64),
  });
  const media = (actor) => read(rpc("avatar_media", actor, { username }));
  const make = async (key) => {
    for (const [variant, size] of [["small", 128], ["medium", 512]])
      await objects.put(key, variant, await sharp({ create: {
        width: size, height: size, channels: 3, background: "red",
      } }).webp().toBuffer());
  };
  const keys = [];
  t.after(async () => {
    for (const key of keys) for (const variant of ["small", "medium"])
      await objects.remove(key, variant).catch(() => {});
  });
  await read(claim(outsider));
  assert.equal((await claim(null)).status, 401);
  assert.equal((await rpc("avatar_moderate", outsider, {
    member: owner.id, hidden: true, reason: "Unauthorized",
  })).status, 403);
  const first = await read(claim(owner)); keys.push(first);
  await make(first);
  assert.equal((await queryWorker("select internal.avatar_finish($1,$2) as saved", [owner.id, first])).rows[0].saved, true);
  assert.equal(await media(owner), first);
  assert.equal(await media(outsider), null);
  assert.equal(await media(null), null);
  assert.equal((await rest("profile_avatars?select=owner", owner.token)).status, 404);
  assert.ok((await rest("profiles?username=eq." + username, owner.token, {
    visibility: "campus",
  }, "PATCH")).ok);
  assert.equal(await media(outsider), first);
  assert.equal(await media(null), null);
  assert.ok((await rest("profiles?username=eq." + username, owner.token, {
    visibility: "public",
  }, "PATCH")).ok);
  assert.equal(await media(null), first);
  assert.ok((await rpc("avatar_moderate", admin, {
    member: owner.id, hidden: true, reason: "Synthetic moderation",
  })).ok);
  assert.equal(await media(owner), null);
  assert.equal(await media(null), null);
  assert.ok((await rpc("avatar_moderate", admin, {
    member: owner.id, hidden: false, reason: "Synthetic restoration",
  })).ok);
  assert.equal(await media(null), first);
  const stale = await read(claim(owner)); keys.push(stale);
  const replacement = await read(claim(owner)); keys.push(replacement);
  assert.notEqual(stale, replacement);
  await make(stale); await make(replacement);
  assert.equal((await queryWorker("select internal.avatar_finish($1,$2) as saved", [owner.id, stale])).rows[0].saved, false);
  assert.equal((await queryWorker("select internal.avatar_finish($1,$2) as saved", [owner.id, replacement])).rows[0].saved, true);
  assert.equal(await media(null), replacement);
  const unused = (await queryWorker("select internal.photo_unused($1::uuid[]) as key", [[first,stale,replacement]])).rows.map((row) => row.key);
  assert.ok(unused.includes(first)); assert.ok(unused.includes(stale));
  assert.ok(!unused.includes(replacement));
  assert.ok((await rpc("avatar_remove", outsider, {})).ok);
  assert.equal(await media(null), replacement);
  assert.ok((await rpc("avatar_remove", owner, {})).ok);
  assert.equal(await media(owner), null);
  assert.ok((await queryWorker("select internal.photo_unused($1::uuid[]) as key", [[replacement]])).rows.length);
  const failed = await read(claim(owner)); keys.push(failed);
  const image = await sharp({ create: { width: 64, height: 64, channels: 3, background: "blue" } }).webp().toBuffer();
  async function* variants() {
    yield { variant: "small", bytes: image, width: 128, height: 128 };
    yield { variant: "medium", bytes: image, width: 512, height: 512 };
  }
  await assert.rejects(persistAvatarAttempt(owner.id, failed, variants(), {
    store: { ...objects, put: async (key, variant, bytes) => {
      if (variant === "medium") throw Error("Synthetic partial disk write");
      await objects.put(key, variant, bytes);
    } },
  }), /Synthetic partial disk write/);
  await assert.rejects(objects.read(failed, "small"), { code: "ENOENT" });
  assert.equal(await media(owner), null);
  assert.ok((await db.query("select 1 from editorial.audit where target=$1 and action='avatar_hide'", [owner.id])).rowCount);
  const suspended = await identity();
  const suspendedName = "avs_" + suspended.id.slice(0, 8);
  assert.ok((await rest("profiles", suspended.token, {
    username: suspendedName, display_name: "Synthetic suspended avatar", visibility: "public",
  })).ok);
  const suspendClaim = await read(rpc("avatar_claim", suspended, {
    source_bytes: 1000, source_hash: "b".repeat(64),
  }));
  keys.push(suspendClaim);
  await make(suspendClaim);
  assert.equal((await queryWorker("select internal.avatar_finish($1,$2) as saved", [suspended.id, suspendClaim])).rows[0].saved, true);
  assert.equal(await read(rpc("avatar_media", null, { username: suspendedName })), suspendClaim);
  assert.ok((await rpc("manage_member", admin, {
    target_id: suspended.id, expected_title: "student", next_title: "student",
    expected_status: "active", next_status: "suspended",
  })).ok);
  assert.equal(await read(rpc("avatar_media", null, { username: suspendedName })), null);
  assert.equal(await read(rpc("avatar_media", suspended, { username: suspendedName })), null);
  assert.equal((await rpc("avatar_claim", suspended, {
    source_bytes: 1000, source_hash: "b".repeat(64),
  })).status, 403);
});
