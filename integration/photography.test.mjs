import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import sharp from "sharp";
import { database } from "../scripts/db.mjs";
import { identity, rest, testAdmin } from "../scripts/synthetic.mjs";

process.env.TPC_MEDIA_TEST = "1";
const { objects, queryWorker, collectPhotos, variants, persistPhotoAttempt } =
  await import("../src/server/photo-storage.mjs");
const rpc = (name, user, args) => rest("rpc/photo_" + name, user?.token, args);
const read = async (response) => {
  const result = await response;
  assert.ok(
    result.ok,
    "Unexpected HTTP " +
      result.status +
      " " +
      (result.ok ? "" : await result.text()),
  );
  return result.json();
};
const publish = async (post, user) =>
  assert.equal((await rpc("publish", user, { post })).status, 204);
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const reserve = (
  user,
  operation,
  sizes,
  visibility = "campus",
  hashes = sizes.map((n) => hash(Buffer.alloc(n))),
) =>
  rpc("reserve", user, {
    operation,
    sizes,
    hashes,
    visibility,
    caption: "Synthetic test photograph",
    category: "landscape",
  });

test("photography integrates PostgreSQL ACLs, quotas and isolated local objects", async (t) => {
  const db = database(true);
  await db.connect();
  t.after(() => db.end());
  const sql = (text, values) => db.query(text, values);
  async function asMember(client, user) {
    await client.query("begin");
    await client.query("set local role authenticated");
    await client.query("select set_config('request.jwt.claims',$1,true)", [
      Buffer.from(user.token.split(".")[1], "base64url").toString(),
    ]);
  }
  const owner = await identity(),
    member = await identity();
  for (const user of [owner, member])
    assert.ok(
      (
        await rest("profiles", user.token, {
          username: "m3_" + user.id.slice(0, 8),
          display_name: "Synthetic member",
          visibility: "public",
        })
      ).ok,
    );
  const ids = [];
  const id = randomUUID;
  const track = (state) => {
    ids.push(state.id);
    return state;
  };
  async function remove() {
    await sql("delete from public.photo_posts where id=any($1::uuid[])", [ids]);
  }
  const fixture = await sharp({
    create: { width: 40, height: 30, channels: 3, background: "darkred" },
  })
    .webp()
    .toBuffer();
  async function make(user, operation, visibility = "campus") {
    const {
      id: post,
      images: [image],
    } = track(
      await read(
        reserve(user, operation, [fixture.length], visibility, [hash(fixture)]),
      ),
    );
    const { key } = await read(rpc("claim", user, { post, image: image.id }));
    for (const variant of Object.keys(variants))
      await objects.put(key, variant, fixture);
    const { rows } = await queryWorker(
      "select internal.photo_finish($1,$2,40,30,'{}'::jsonb) as saved",
      [image.id, key],
    );
    assert.equal(rows[0].saved, true);
    await publish(post, user);
    return { post, image: image.id, key };
  }
  try {
    await t.test(
      "editorial audiences, feature consent and audited moderation",
      async () => {
        const admin = await testAdmin();
        const writer = await identity();
        assert.ok(
          (
            await rest("profiles", writer.token, {
              username: "m5_" + writer.id.slice(0, 8),
              display_name: "Synthetic editorial member",
              visibility: "private",
            })
          ).ok,
        );
        const write = (actor, action, payload) =>
          rest("rpc/editorial_write", actor.token, { action, payload });
        const editorial = (scope, actor, page = 0) =>
          read(rest("rpc/editorial_read", actor?.token, { scope, page }));
        const findAnnouncement = async (scope, actor, idOrTitle, byTitle = false) => {
          for (let page = 0; page < 10000; page++) {
            const batch = await editorial(scope, actor, page);
            const match = batch.announcements.find((row) =>
              byTitle ? row.title === idOrTitle : row.id === idOrTitle,
            );
            if (match) return match;
            if (batch.announcements.length < 20) return undefined;
          }
          return undefined;
        };
        const adminReport = async (reportId) => {
          for (let page = 0; page < 100; page++) {
            const batch = await read(rest("rpc/editorial_read", admin.token, { scope: "admin", page }));
            const match = batch.reports.find((row) => row.id === reportId);
            if (match) return match;
            if (batch.reports.length < 20) break;
          }
          assert.fail("Admin report not found in paginated queue");
        };
        const featured = (post) =>
          read(rest("rpc/editorial_photograph", undefined, { post_id: post }));
        const announcement = {
          title: "Synthetic campus " + randomUUID(),
          body: "Campus only notice",
          audience: "campus",
          publish_at: new Date(Date.now() + 60000).toISOString(),
        };
        assert.equal(
          (await write(member, "announcement", announcement)).status,
          403,
        );
        assert.equal(
          (await rest("rpc/editorial_read", undefined, { scope: "admin" }))
            .status,
          401,
        );
        assert.ok((await write(admin, "announcement", announcement)).ok);
        const item = await findAnnouncement("admin", admin, announcement.title, true);
        assert.ok(item);
        assert.equal(await findAnnouncement("campus", member, item.id), undefined);
        assert.ok(
          (
            await write(admin, "announcement", {
              ...announcement,
              id: item.id,
              publish_at: new Date(Date.now() - 60000).toISOString(),
            })
          ).ok,
        );
        assert.ok(await findAnnouncement("campus", member, item.id));
        assert.equal(await findAnnouncement("public", undefined, item.id), undefined);
        assert.ok((await write(admin, "retract", { id: item.id })).ok);
        assert.ok(
          !(await editorial("campus", member)).announcements.some(
            (row) => row.id === item.id,
          ),
        );
        const { post, image } = await make(writer, id(), "public");
        assert.equal(
          (await write(admin, "feature", { id: post, kind: "featured" }))
            .status,
          403,
        );
        assert.equal(
          (await write(member, "feature_consent", { id: post, enabled: true }))
            .status,
          403,
        );
        assert.ok(
          (await write(writer, "feature_consent", { id: post, enabled: true }))
            .ok,
        );
        assert.ok(
          (await write(admin, "feature", { id: post, kind: "featured" })).ok,
        );
        assert.equal((await featured(post)).length, 1);
        assert.ok(
          (await write(writer, "feature_consent", { id: post, enabled: false }))
            .ok,
        );
        assert.deepEqual(await featured(post), []);
        assert.ok(
          (
            await rpc("engage", member, {
              post,
              operation: "comment",
              message: "Synthetic review comment",
            })
          ).ok,
        );
        const [comment] = await read(rpc("thread", member, { post }));
        assert.ok(
          (
            await write(member, "report", {
              post,
              comment: comment.id,
              reason: "Synthetic comment report",
            })
          ).ok,
        );
        const report = (await editorial("admin", admin)).reports.find(
          (row) => row.comment === comment.id,
        );
        assert.equal(
          (
            await write(member, "hide", {
              id: report.id,
              reason: "Unauthorized",
            })
          ).status,
          403,
        );
        assert.ok(
          (
            await write(admin, "hide", {
              id: report.id,
              reason: "Synthetic moderation decision",
            })
          ).ok,
        );
        assert.deepEqual(await read(rpc("thread", member, { post })), []);
        assert.ok(
          (
            await write(member, "report", {
              post,
              reason: "Synthetic photo report",
            })
          ).ok,
        );
        const photoReport = (await editorial("admin", admin)).reports.find(
          (row) => row.post === post && !row.comment,
        );
        assert.ok(
          (
            await write(admin, "hide", {
              id: photoReport.id,
              reason: "Synthetic photo moderation",
            })
          ).ok,
        );
        assert.equal(await read(rpc("media", null, { image })), null);
        assert.ok(
          (await editorial("admin", admin)).audit.some(
            (row) => row.target === photoReport.id && row.action === "hide",
          ),
        );
        assert.ok(
          (
            await write(admin, "restore", {
              id: photoReport.id,
              reason: "Synthetic restore",
            })
          ).ok,
        );
        assert.ok(await read(rpc("media", null, { image })));
        const contested = await make(writer, id(), "public");
        assert.ok((await write(owner, "report", {
          post: contested.post,
          reason: "Synthetic hide decision",
        })).ok);
        assert.ok((await write(member, "report", {
          post: contested.post,
          reason: "Synthetic dismissed decision",
        })).ok);
        const reports = (await editorial("admin", admin)).reports;
        const hidden = reports.find((row) => row.reason === "Synthetic hide decision");
        const dismissed = reports.find((row) => row.reason === "Synthetic dismissed decision");
        assert.ok(hidden && dismissed);
        assert.equal((await write(member, "restore", { id: hidden.id, reason: "Unauthorized" })).status, 403);
        assert.equal((await rest("rpc/write_legacy", admin.token, { action: "restore", payload: { id: hidden.id, reason: "Bypass" } })).status, 404);
        assert.ok((await write(admin, "hide", { id: hidden.id, reason: "Hide" })).ok);
        assert.ok((await write(admin, "dismiss", { id: dismissed.id, reason: "Dismiss" })).ok);
        assert.equal((await adminReport(hidden.id)).can_restore, true);
        assert.equal((await adminReport(dismissed.id)).can_restore, false);
        assert.equal(await read(rpc("media", null, { image: contested.image })), null);
        assert.equal((await write(admin, "restore", {
          id: dismissed.id,
          reason: "Wrong report cannot undo hide",
        })).status, 400);
        assert.equal(await read(rpc("media", null, { image: contested.image })), null);
        assert.ok((await write(admin, "restore", { id: hidden.id, reason: "Restore" })).ok);
        assert.ok(await read(rpc("media", null, { image: contested.image })));
        await rpc("delete", writer, { post: contested.post });
        const raced = await make(writer, id(), "public");
        for (const [actor, reason] of [[owner, "Synthetic prior hide"], [member, "Synthetic concurrent hide"]]) {
          assert.ok((await write(actor, "report", { post: raced.post, reason })).ok);
        }
        const raceReports = (await editorial("admin", admin)).reports;
        const prior = raceReports.find((row) => row.reason === "Synthetic prior hide");
        const concurrent = raceReports.find((row) => row.reason === "Synthetic concurrent hide");
        assert.ok(prior && concurrent);
        assert.ok((await write(admin, "hide", { id: prior.id, reason: "Prior hide" })).ok);
        const blocker = database(true);
        await blocker.connect();
        try {
          await blocker.query("begin");
          await blocker.query("update public.photo_posts set moderated=true where id=$1", [raced.post]);
          await blocker.query("update editorial.reports set resolved=true where id=$1", [concurrent.id]);
          await blocker.query("insert into editorial.audit(actor,action,target,reason) values($1,'hide',$2,'Concurrent hide')", [admin.id, concurrent.id]);
          const attemptedRestore = write(admin, "restore", { id: prior.id, reason: "Stale restore" });
          let waiting = false;
          for (let attempt = 0; attempt < 80 && !waiting; attempt++) {
            waiting = (await db.query("select exists(select 1 from pg_stat_activity where wait_event_type='Lock' and query like '%editorial_write%') as waiting")).rows[0].waiting;
            if (!waiting) await new Promise((resolve) => setTimeout(resolve, 15));
          }
          assert.ok(waiting, "Restore must wait for the overlapping hide");
          await blocker.query("commit");
          assert.equal((await attemptedRestore).status, 400);
        } finally {
          await blocker.query("rollback").catch(() => {});
          await blocker.end();
        }
        assert.equal(await read(rpc("media", null, { image: raced.image })), null);
        assert.equal((await adminReport(concurrent.id)).can_restore, true);
        assert.ok((await write(admin, "restore", { id: concurrent.id, reason: "Latest hide reversed" })).ok);
        await rpc("delete", writer, { post: raced.post });
        await rpc("delete", writer, { post });
      },
    );
    await t.test(
      "permalinks cannot be reassigned after concurrent reuse and deletion",
      async () => {
        const operation = id();
        const [a, repeated, b] = await Promise.all([
          reserve(owner, operation, [fixture.length], "public", [
            hash(fixture),
          ]),
          reserve(owner, operation, [fixture.length], "public", [
            hash(fixture),
          ]),
          reserve(member, operation, [fixture.length], "public", [
            hash(fixture),
          ]),
        ]).then((results) => Promise.all(results.map(read)));
        track(a);
        track(b);
        assert.deepEqual(a, repeated);
        assert.notEqual(a.id, b.id);
        assert.notEqual(a.id, operation);
        const published = await make(owner, operation, "public");
        assert.equal(published.post, a.id);
        assert.equal(
          (await read(rpc("discard", owner, { operation }))).state,
          "published",
        );
        assert.equal(
          (await read(rpc("uploads", owner, { operation })))[0].id,
          a.id,
        );
        assert.equal((await rpc("delete", owner, { post: a.id })).status, 204);
        await sql(
          "update internal.photo_operations set created_at=now()-interval '25 hours' where post_id=$1",
          [a.id],
        );
        await collectPhotos();
        assert.equal(
          (
            await reserve(owner, operation, [fixture.length], "public", [
              hash(fixture),
            ])
          ).status,
          409,
        );
        const tried = track(await read(reserve(member, a.id, [100], "public")));
        assert.notEqual(tried.id, a.id);
        assert.deepEqual(
          await read(rpc("feed", null, { post_filter: a.id })),
          [],
        );
        const racing = id();
        const [reservation, discard] = await Promise.all([
          reserve(member, racing, [100]),
          rpc("discard", member, { operation: racing }),
        ]);
        assert.ok(reservation.ok || reservation.status === 409);
        assert.equal((await read(discard)).state, "closed");
        assert.equal(
          (await read(rpc("uploads", member, { operation: racing })))[0].state,
          "closed",
        );
        assert.equal((await reserve(member, racing, [100])).status, 409);
        await remove();
        await sql(
          "delete from internal.photo_rate where member=any($1::uuid[])",
          [[owner.id, member.id]],
        );
      },
    );
    await t.test(
      "rate limits survive discarded drafts and cancellation is order independent",
      async () => {
        const actor = await identity();
        assert.ok(
          (
            await rest("profiles", actor.token, {
              username: "m3_" + actor.id.slice(0, 8),
              display_name: "Synthetic member",
            })
          ).ok,
        );
        const cancelled = id();
        assert.equal(
          (await read(rpc("discard", actor, { operation: cancelled }))).state,
          "closed",
        );
        assert.equal((await reserve(actor, cancelled, [100])).status, 409);
        for (let i = 0; i < 10; i++) {
          const operation = id();
          track(await read(reserve(actor, operation, [100])));
          assert.equal(
            (await read(rpc("discard", actor, { operation }))).state,
            "closed",
          );
        }
        const throttled = await reserve(actor, id(), [100]);
        assert.equal((await throttled.json()).code, "54000");
      },
    );
    await t.test(
      "atomic quota, idempotency, and direct data boundary",
      async () => {
        const [limit] = (
          await sql("select quota_bytes from internal.photo_limits")
        ).rows;
        await sql("update internal.photo_limits set quota_bytes=6000000");
        try {
          const first = id(),
            second = id();
          const requests = await Promise.all([
            reserve(owner, first, [100]),
            reserve(owner, second, [100]),
          ]);
          assert.equal(requests.filter((r) => r.ok).length, 1);
          assert.equal(
            (await requests.find((r) => !r.ok).json()).code,
            "54000",
          );
          const operation = requests[0].ok ? first : second;
          const accepted = track(await requests.find((r) => r.ok).json());
          const winner = accepted.id;
          assert.notEqual(winner, operation);
          assert.deepEqual(
            await read(reserve(owner, operation, [100])),
            accepted,
          );
          assert.equal((await reserve(owner, operation, [101])).status, 409);
          assert.equal(
            (
              await rpc("claim", member, {
                post: winner,
                image: accepted.images[0].id,
              })
            ).status,
            403,
          );
          assert.equal(
            (await rpc("publish", owner, { post: winner })).status,
            409,
          );
          assert.equal((await rest("photo_posts", owner.token)).status, 403);
          assert.equal(
            (await rest("photo_images", owner.token, { ready: true }, "PATCH"))
              .status,
            403,
          );
          assert.equal(
            (
              await sql(
                "select has_function_privilege('authenticated','internal.photo_finish(uuid,uuid,integer,integer,jsonb)','execute') as allowed",
              )
            ).rows[0].allowed,
            false,
          );
          await assert.rejects(queryWorker("select email from auth.users"), {
            code: "42501",
          });
        } finally {
          await sql("update internal.photo_limits set quota_bytes=$1", [
            limit.quota_bytes,
          ]);
          await remove();
        }
      },
    );
    await t.test(
      "privacy, private bookmarks, deletion and orphan cleanup",
      async () => {
        const saved = await make(owner, id());
        const imageArgs = { image: saved.image };
        assert.equal(await read(rpc("media", null, imageArgs)), null);
        assert.equal(await read(rpc("media", member, imageArgs)), saved.key);
        assert.deepEqual(await objects.read(saved.key, "small"), fixture);
        assert.equal(
          (
            await rpc("engage", member, {
              post: saved.post,
              operation: "bookmark",
            })
          ).status,
          204,
        );
        assert.equal(
          (await read(rpc("feed", owner, { saved_only: true }))).length,
          0,
        );
        assert.equal(
          (await read(rpc("feed", member, { saved_only: true })))[0].id,
          saved.post,
        );
        assert.equal(
          (
            await rpc("edit", member, {
              post: saved.post,
              caption: "bad",
              category: "street",
              visibility: "private",
            })
          ).status,
          403,
        );
        assert.equal(
          (
            await rpc("edit", owner, {
              post: saved.post,
              caption: "private",
              category: "street",
              visibility: "private",
            })
          ).status,
          204,
        );
        assert.equal(await read(rpc("media", member, imageArgs)), null);
        assert.deepEqual(
          await read(rpc("feed", member, { saved_only: true })),
          [],
        );
        assert.equal(
          (await rpc("delete", member, { post: saved.post })).status,
          204,
        );
        assert.equal(await read(rpc("media", owner, imageArgs)), saved.key);
        const orphan = randomUUID();
        await objects.put(orphan, "small", fixture);
        const cleaned = await collectPhotos(Date.now() + 660_000);
        assert.ok(cleaned.removed >= 1);
        await assert.rejects(objects.read(orphan, "small"), { code: "ENOENT" });
        assert.deepEqual(await objects.read(saved.key, "small"), fixture);
        await rpc("delete", owner, { post: saved.post });
        assert.equal(await read(rpc("media", owner, imageArgs)), null);
        await collectPhotos(Date.now() + 660_000);
        await assert.rejects(objects.read(saved.key, "small"), {
          code: "ENOENT",
        });
      },
    );
    await t.test(
      "interrupted leases can retry, stale workers cannot publish, and abandoned drafts expire",
      async () => {
        const operation = id();
        const {
          id: post,
          images: [image],
        } = track(await read(reserve(owner, operation, [fixture.length])));
        const first = await read(
          rpc("claim", owner, { post, image: image.id }),
        );
        assert.equal(
          (await rpc("claim", owner, { post, image: image.id })).status,
          409,
        );
        await sql(
          "update public.photo_images set lease_until=now()-interval '1 second' where id=$1",
          [image.id],
        );
        const second = await read(
          rpc("claim", owner, { post, image: image.id }),
        );
        assert.notEqual(first.key, second.key);
        assert.equal(
          (
            await queryWorker(
              "select internal.photo_finish($1,$2,40,30,'{}'::jsonb) as saved",
              [image.id, first.key],
            )
          ).rows[0].saved,
          false,
        );
        await sql(
          "update public.photo_posts set created_at=now()-interval '25 hours' where id=$1",
          [post],
        );
        assert.ok((await collectPhotos()).drafts >= 1);
        assert.equal(
          (await reserve(owner, operation, [fixture.length])).status,
          409,
        );
        assert.equal(
          (await sql("select id from public.photo_posts where id=$1", [post]))
            .rowCount,
          0,
        );
      },
    );
    await t.test(
      "keyset pages are stable and suspension affects existing sessions",
      async () => {
        const originals = [];
        for (let n = 0; n < 14; n++) {
          const user = n % 2 ? member : owner;
          originals.push(await make(user, id(), "public"));
        }
        const first = await read(
          rpc("feed", null, { category_filter: "landscape" }),
        );
        assert.equal(first.length, 13);
        const cursor = first[11];
        const second = await read(
          rpc("feed", null, {
            category_filter: "landscape",
            before_time: cursor.published,
            before_id: cursor.id,
          }),
        );
        const all = [...first.slice(0, 12), ...second].map((p) => p.id);
        assert.equal(new Set(all).size, all.length);
        assert.ok(originals.every((p) => all.includes(p.post)));
        try {
          await sql(
            "update public.members set status='suspended' where id=$1",
            [owner.id],
          );
          assert.equal(
            await read(rpc("media", null, { image: originals[0].image })),
            null,
          );
          assert.equal(
            (
              await rpc("engage", owner, {
                post: originals[1].post,
                operation: "like",
              })
            ).status,
            403,
          );
        } finally {
          await sql("update public.members set status='active' where id=$1", [
            owner.id,
          ]);
        }
      },
    );
    await t.test(
      "comment rate serializes overlapping transactions and releases rolled-back allowances",
      async () => {
        const args = {
          post: ids.at(-1),
          operation: "comment",
          message: "Synthetic rate fixture",
        };
        for (let i = 0; i < 4; i++)
          assert.equal((await rpc("engage", member, args)).status, 204);
        const transaction = database(true);
        await transaction.connect();
        async function overlap(outcome) {
          await asMember(transaction, member);
          await transaction.query(
            "select public.photo_engage($1,'comment',true,'overlapping fixture')",
            [args.post],
          );
          const contender = rpc("engage", member, args);
          try {
            let waiting = false;
            for (let i = 0; i < 80 && !waiting; i++) {
              waiting = (
                await sql(
                  "select exists(select 1 from pg_stat_activity where wait_event_type='Lock' and query like '%photo_engage%') as waiting",
                )
              ).rows[0].waiting;
              if (!waiting)
                await new Promise((resolve) => setTimeout(resolve, 25));
            }
            assert.equal(
              waiting,
              true,
              "The competing request must overlap the uncommitted fifth comment",
            );
          } finally {
            await transaction.query(outcome);
          }
          return contender;
        }
        try {
          assert.equal((await overlap("rollback")).status, 204);
          await sql(
            "delete from public.photo_comments where id=(select id from public.photo_comments where post_id=$1 order by created_at desc limit 1)",
            [args.post],
          );
          const rejected = await overlap("commit");
          assert.equal((await rejected.json()).code, "54000");
          assert.equal(
            (await read(rpc("thread", member, { post: args.post }))).length,
            5,
          );
          await sql(
            "update public.photo_comments set created_at=now()-interval '61 seconds' where post_id=$1",
            [args.post],
          );
          assert.equal((await rpc("engage", member, args)).status, 204);
        } finally {
          await transaction.end();
        }
      },
    );
    await t.test(
      "failed storage writes and ambiguous commits reconcile without leaking quota or variants",
      async () => {
        const fixtureOwner = await identity();
        assert.ok(
          (
            await rest("profiles", fixtureOwner.token, {
              username: "m3_" + fixtureOwner.id.slice(0, 8),
              display_name: "Storage test member",
            })
          ).ok,
        );
        const operation = id();
        const reserveFixture = () =>
          reserve(fixtureOwner, operation, [fixture.length], "public", [
            hash(fixture),
          ]);
        const {
          id: post,
          images: [image],
        } = track(await read(reserveFixture()));
        const keyFor = async () =>
          (await read(rpc("claim", fixtureOwner, { post, image: image.id })))
            .key;
        async function* output() {
          for (const variant of Object.keys(variants))
            yield { variant, bytes: fixture, width: 40, height: 30 };
        }
        for (const failAfter of [1, 2, 3, 4]) {
          const key = await keyFor();
          let count = 0;
          await assert.rejects(
            persistPhotoAttempt(
              image.id,
              key,
              output(),
              {},
              {
                store: {
                  ...objects,
                  async put(lease, variant, bytes) {
                    count++;
                    await objects.put(
                      lease,
                      variant,
                      count === failAfter ? bytes.subarray(0, 10) : bytes,
                    );
                    if (count === failAfter)
                      throw Error("injected partial write");
                  },
                },
                async query(statement, args) {
                  if (failAfter === 4 && statement.includes("photo_finish"))
                    throw Error("injected precommit failure");
                  return queryWorker(statement, args);
                },
              },
            ),
            /injected/,
          );
          for (const variant of Object.keys(variants))
            await assert.rejects(objects.read(key, variant), {
              code: "ENOENT",
            });
          assert.equal((await read(reserveFixture())).images[0].ready, false);
        }
        const last = await keyFor();
        await assert.rejects(
          persistPhotoAttempt(
            image.id,
            last,
            output(),
            {},
            {
              async query(statement, args) {
                const result = await queryWorker(statement, args);
                if (statement.includes("photo_finish"))
                  throw Error("lost commit response");
                return result;
              },
            },
          ),
          /lost commit response/,
        );
        assert.equal((await read(reserveFixture())).images[0].ready, true);
        assert.equal(
          (
            await sql(
              "select sum(source_bytes+5242880)::int as quota from public.photo_images where post_id=$1",
              [post],
            )
          ).rows[0].quota,
          fixture.length + 5242880,
        );
        await publish(post, fixtureOwner);
        for (const variant of Object.keys(variants))
          assert.deepEqual(await objects.read(last, variant), fixture);
        assert.equal((await rpc("delete", fixtureOwner, { post })).status, 204);
        assert.equal(
          (
            await sql(
              "select count(*)::int as slots from public.photo_images where post_id=$1",
              [post],
            )
          ).rows[0].slots,
          0,
        );
      },
    );
    await t.test(
      "bounded processing retries survive failures and are scoped to the account",
      async () => {
        const a = await make(member, id());
        const operation = id();
        const retrying = await identity();
        assert.ok(
          (
            await rest("profiles", retrying.token, {
              username: "m3_" + retrying.id.slice(0, 8),
              display_name: "Retry test member",
            })
          ).ok,
        );
        const {
          id: post,
          images: [image],
        } = track(await read(reserve(retrying, operation, [100])));
        for (let i = 0; i < 12; i++) {
          const { key } = await read(
            rpc("claim", retrying, { post, image: image.id }),
          );
          await queryWorker("select internal.photo_release($1,$2)", [
            image.id,
            key,
          ]);
        }
        assert.equal(
          (
            await (
              await rpc("claim", retrying, { post, image: image.id })
            ).json()
          ).code,
          "54000",
        );
        assert.deepEqual(
          await read(rpc("claim", member, { post: a.post, image: a.image })),
          { ready: true },
        );
        const other = track(await read(reserve(member, id(), [100])));
        assert.ok(
          (
            await read(
              rpc("claim", member, {
                post: other.id,
                image: other.images[0].id,
              }),
            )
          ).key,
        );
        await sql(
          "update internal.photo_attempts set window_start=now()-interval '61 seconds' where member=$1 and kind='process'",
          [retrying.id],
        );
        assert.ok(
          (await read(rpc("claim", retrying, { post, image: image.id }))).key,
        );
      },
    );
  } finally {
    // The suspended fixture's old token is intentionally invalid. Cleanup only
    // the UUIDs generated by this test in the isolated cluster.
    await sql("delete from public.photo_posts where id=any($1::uuid[])", [ids]);
    await collectPhotos(Date.now() + 660_000);
  }
});
