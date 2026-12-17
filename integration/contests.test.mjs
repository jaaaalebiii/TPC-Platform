import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import sharp from "sharp";
import { database } from "../scripts/db.mjs";
import { identity, rest, testAdmin } from "../scripts/synthetic.mjs";

process.env.TPC_MEDIA_TEST = "1";
const { objects, persistContestAttempt, collectPhotos, queryWorker } =
  await import("../src/server/photo-storage.mjs");
const rpc = (name, user, data) =>
  rest("rpc/contest_" + name, user?.token, data);
const apply = (id, user, action, payload = {}) =>
  rpc("apply", user, { event_id: id, action, payload });
const read = async (request) => {
  const result = await request;
  if (!result.ok) assert.fail(result.status + " " + (await result.text()));
  return result.json();
};
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");

test("M4 contest boundaries with real OTP, PostgreSQL, and private storage", async (t) => {
  const db = database(true);
  await db.connect();
  t.after(() => db.end());
  const admin = await testAdmin();
  async function member(label) {
    const actor = await identity();
    const username = "m4_" + actor.id.slice(0, 8);
    assert.ok(
      (
        await rest("profiles", actor.token, {
          username,
          display_name: label,
          visibility: "public",
        })
      ).ok,
    );
    return { ...actor, username, label };
  }
  const entrant = await member("Synthetic contestant Alpha");
  const first = await member("Synthetic faculty judge One");
  const second = await member("Synthetic faculty judge Two");
  const stranger = await member("Synthetic unauthorized viewer");
  const original = await sharp({
    create: { width: 60, height: 40, channels: 3, background: "red" },
  })
    .withExif({ IFD0: { Artist: entrant.label } })
    .jpeg()
    .toBuffer();
  const variant = await sharp(original).webp().toBuffer();
  const config = {
    name: "Synthetic M4 contest",
    theme: "Reflections",
    rules: "Synthetic rules",
    eligibility: "invite",
    blind: true,
    opens: new Date(Date.now() + 60000).toISOString(),
    closes: new Date(Date.now() + 120000).toISOString(),
    limit: 1,
    capacity: 10,
    rubric: [
      { label: "Light", max: 5, weight: 2 },
      { label: "Composition", max: 10, weight: 1 },
    ],
  };
  const op = randomUUID();
  let contest, submission, secondEntry;
  const create = (user, operation = op) =>
    apply(null, user, "create", { ...config, operation });
  const view = (area, user) => rpc("view", user, { area, event_id: contest });
  const status = (user, operation) =>
    rpc("operation", user, { event_id: contest, operation });
  const reserve = (user, operation = randomUUID(), extra = {}) =>
    apply(contest, user, "reserve", {
      operation,
      caption: "Unpublished contact " + user.label,
      consent: user === entrant,
      size: original.length,
      hash: digest(original),
      ...extra,
    });
  await t.test("non-blind identity is separately consented and scoped", async () => {
    contest = (await read(apply(null, admin, "create", {...config, operation: randomUUID(), blind:false, eligibility:"campus"}))).id;
    await read(apply(contest, admin, "judge", {username:first.username,enabled:true}));
    await read(apply(contest, admin, "schedule"));
    await db.query("update competition.contests set opens=clock_timestamp()-interval '1 minute' where id=$1",[contest]);
    await db.query("update public.profiles set visibility='private' where id=$1",[entrant.id]);
    const hidden=await read(reserve(entrant,randomUUID(),{judgeIdentity:entrant.label}));
    const shared=await read(reserve(second,randomUUID(),{judgeIdentity:"Contest alias",judgeConsent:true}));
    await finish(entrant,hidden);
    await finish(second,shared);
    await assert.rejects(db.query("update competition.contests set blind=true where id=$1",[contest]),{code:"23514"});
    await db.query("update competition.contests set closes=clock_timestamp()-interval '1 second' where id=$1",[contest]);
    await read(apply(contest,admin,"start"));
    const rows=(await read(view("student",first))).judging;
    assert.equal(rows.find(row=>row.id===hidden.entry).photographer,null);
    assert.equal(rows.find(row=>row.id===shared.entry).photographer,"Contest alias");
    assert.equal((await read(view("student",stranger))).judging,undefined);
    assert.deepEqual(await read(rest("profiles?select=display_name&username=eq."+entrant.username,first.token)),[]);
  });
  const permit = (entry, purpose, user) =>
    rpc("media", user, { entry_id: entry, purpose });
  async function finish(user, reservation) {
    const { key } = await read(
      rpc("claim", user, { event_id: contest, file_id: reservation.file }),
    );
    async function* output() {
      yield { variant: "large", bytes: variant, width: 60, height: 40 };
      yield { variant: "original", bytes: original, width: 60, height: 40 };
    }
    assert.equal(
      await persistContestAttempt(reservation.file, key, output()),
      true,
    );
    assert.deepEqual(await objects.read(key, "original"), original);
    return key;
  }
  await t.test(
    "role boundaries, idempotent creation and pre-opening eligibility",
    async () => {
      assert.equal((await create(first)).status, 403);
      const [created, repeated] = await Promise.all([
        read(create(admin)),
        read(create(admin)),
      ]);
      contest = created.id;
      assert.equal(repeated.id, contest);
      assert.equal(await read(view("public", null)), null);
      assert.equal((await view("admin", first)).status, 403);
      assert.equal((await rest("entries", entrant.token)).status, 404);
      for (const actor of [first, second])
        await read(
          apply(contest, admin, "judge", {
            username: actor.username,
            enabled: true,
          }),
        );
      for (const actor of [entrant, first])
        await read(
          apply(contest, admin, "invite", {
            username: actor.username,
            enabled: true,
          }),
        );
      await read(apply(contest, admin, "schedule"));
      assert.equal((await reserve(entrant)).status, 403);
      await db.query(
        "update competition.contests set opens=clock_timestamp()-interval '1 minute' where id=$1",
        [contest],
      );
      assert.equal((await reserve(stranger)).status, 403);
    },
  );
  await t.test(
    "concurrent limits, private original, retry, editing and withdrawal",
    async () => {
      const a = randomUUID(),
        b = randomUUID();
      const responses = await Promise.all([
        reserve(entrant, a),
        reserve(entrant, b),
      ]);
      assert.equal(responses.filter((r) => r.ok).length, 1);
      assert.equal((await responses.find((r) => !r.ok).json()).code, "54000");
      const operation = responses[0].ok ? a : b;
      const draft = await responses.find((r) => r.ok).json();
      assert.equal((await read(reserve(entrant, operation))).file, draft.file);
      assert.equal(await read(status(stranger, operation)), null);
      assert.equal(
        (
          await rpc("claim", stranger, {
            event_id: contest,
            file_id: draft.file,
          })
        ).status,
        403,
      );
      assert.equal(await read(permit(draft.entry, "mine", entrant)), null);
      assert.equal(
        (
          await apply(contest, stranger, "entry_edit", {
            entry: draft.entry,
            caption: "forged",
          })
        ).status,
        403,
      );
      const key = await finish(entrant, draft);
      assert.equal((await read(status(entrant, operation))).state, "ready");
      assert.equal(await read(permit(draft.entry, "mine", entrant)), key);
      assert.equal(await read(permit(draft.entry, "judge", first)), null);
      assert.equal(await read(permit(draft.entry, "mine", admin)), null);
      const replacement = await read(
        reserve(entrant, randomUUID(), { entry: draft.entry }),
      );
      assert.equal(await read(permit(draft.entry, "mine", entrant)), key);
      await read(
        apply(contest, entrant, "discard", {
          operation: replacement.operation,
        }),
      );
      assert.equal(await read(permit(draft.entry, "mine", entrant)), key);
      await read(
        apply(contest, entrant, "entry_edit", {
          entry: draft.entry,
          caption: "Private revised caption",
        }),
      );
      const withdrawn = await read(reserve(first));
      await finish(first, withdrawn);
      await read(apply(contest, first, "withdraw", { entry: withdrawn.entry }));
      assert.equal(await read(permit(withdrawn.entry, "mine", first)), null);
      submission = draft.entry;
      const other = await read(reserve(first));
      await finish(first, other);
      secondEntry = other.entry;
    },
  );
  await t.test(
    "deadline race, blind projections and frozen settings",
    async () => {
      const blocker = database(true);
      await blocker.connect();
      try {
        await blocker.query("begin");
        await blocker.query(
          "select id from competition.contests where id=$1 for update",
          [contest],
        );
        await blocker.query(
          "update competition.contests set closes=clock_timestamp()+interval '350 milliseconds' where id=$1",
          [contest],
        );
        const overlap = apply(contest, entrant, "entry_edit", {
          entry: submission,
          caption: "late write",
        });
        let waiting = false;
        for (let i = 0; i < 80 && !waiting; i++) {
          waiting = (
            await db.query(
              "select exists(select 1 from pg_stat_activity where wait_event_type='Lock' and query like '%contest_apply%') as waiting",
            )
          ).rows[0].waiting;
          if (!waiting) await new Promise((resolve) => setTimeout(resolve, 15));
        }
        assert.ok(
          waiting,
          "The request reached PostgreSQL before the lock was released",
        );
        await new Promise((resolve) => setTimeout(resolve, 400));
        await blocker.query("commit");
        assert.equal((await overlap).status, 400);
      } finally {
        await blocker.end();
      }
      assert.equal((await reserve(entrant)).status, 403);
      await read(apply(contest, admin, "start"));
      assert.equal(
        (await apply(contest, admin, "configure", config)).status,
        400,
      );
      assert.equal(
        (
          await apply(contest, admin, "judge", {
            username: second.username,
            enabled: false,
          })
        ).status,
        400,
      );
      const projection = await read(view("student", second));
      assert.equal(projection.judging.length, 2);
      for (const entry of projection.judging) {
        assert.equal(entry.photographer, null);
        assert.equal(entry.caption, null);
      }
      const serialized = JSON.stringify(projection);
      for (const hidden of [
        entrant.label,
        entrant.id,
        entrant.username,
        "Private revised caption",
        digest(original),
      ])
        assert.ok(!serialized.includes(hidden));
      assert.deepEqual(
        (await read(view("student", first))).judging.map((e) => e.id),
        [submission],
      );
      assert.equal((await read(view("student", stranger))).judging, undefined);
      assert.equal(await read(permit(submission, "judge", stranger)), null);
      assert.equal(await read(permit(secondEntry, "judge", first)), null);
      assert.equal(await read(permit(submission, "original", first)), null);
      assert.equal(await read(permit(submission, "gallery", null)), null);
      assert.ok(await read(permit(submission, "judge", second)));
    },
  );
  await t.test(
    "private cards, weighted rankings, explicit tie audit and atomic publication",
    async () => {
      const score = (
        judge,
        entry,
        marks,
        note = "Synthetic private note",
        version = 0,
      ) =>
        apply(contest, judge, "score", {
          entry,
          marks,
          note,
          shortlisted: true,
          version,
          judge: stranger.id,
        });
      assert.equal((await score(stranger, submission, [4, 8])).status, 403);
      assert.equal((await score(first, secondEntry, [4, 8])).status, 403);
      assert.equal((await score(first, submission, [6, 8])).status, 400);
      await read(score(first, submission, [3, 8]));
      assert.deepEqual(await read(score(first, submission, [3, 8])), {
        version: 1,
      });
      assert.equal((await score(first, submission, [4, 8])).status, 409);
      assert.equal(
        (await read(view("student", second))).judging.find(
          (e) => e.id === submission,
        ).note,
        "",
      );
      const hidden = await read(view("admin", admin));
      assert.ok(!JSON.stringify(hidden).includes("Synthetic private note"));
      assert.equal(
        hidden.ranking.find((e) => e.entry === submission).total,
        null,
      );
      assert.equal((await apply(contest, admin, "approve")).status, 400);
      await Promise.all([
        read(score(second, submission, [5, 8])),
        read(score(second, secondEntry, [4, 8])),
      ]);
      const complete = await read(view("admin", admin));
      assert.deepEqual(
        complete.ranking.map((e) => e.total),
        [80, 80],
      );
      assert.equal((await apply(contest, admin, "approve")).status, 400);
      assert.equal(await read(permit(submission, "tie", stranger)), null);
      assert.ok(await read(permit(submission, "tie", admin)));
      assert.equal(
        (
          await apply(contest, admin, "tie", {
            order: [submission, submission],
            reason: "Invalid duplicate",
          })
        ).status,
        400,
      );
      await read(
        apply(contest, admin, "tie", {
          order: [submission, secondEntry],
          reason: "Synthetic committee decision",
        }),
      );
      assert.equal((await read(view("public", null))).results, undefined);
      assert.equal((await apply(contest, second, "publish")).status, 403);
      await read(apply(contest, admin, "approve"));
      assert.equal((await read(view("public", null))).results, undefined);
      assert.equal((await score(second, submission, [4, 8])).status, 403);
      await Promise.all([
        read(apply(contest, admin, "publish")),
        read(apply(contest, admin, "publish")),
      ]);
      const published = await read(view("public", null));
      assert.deepEqual(
        published.results.map((e) => [e.rank, e.total, e.image]),
        [
          [1, 80, submission],
          [2, 80, null],
        ],
      );
      const audit = (await read(view("admin", admin))).audit;
      assert.equal(audit.filter((e) => e.event === "published").length, 1);
      assert.equal(
        audit.find((e) => e.event === "tie_resolved").detail.reason,
        "Synthetic committee decision",
      );
      assert.ok(await read(permit(submission, "gallery", null)));
      await read(
        apply(contest, entrant, "consent", {
          entry: submission,
          enabled: false,
        }),
      );
      assert.equal(await read(permit(submission, "gallery", null)), null);
      assert.equal((await read(view("public", null))).results[0].caption, null);
      await read(apply(contest, admin, "archive"));
      assert.equal((await read(view("public", null))).results[0].rank, 1);
      await assert.rejects(queryWorker("select * from competition.entries"), {
        code: "42501",
      });
      await collectPhotos(Date.now() + 660000);
    },
  );
  await t.test(
    "late worker completion leaves no visible submission or partial objects",
    async () => {
      contest = (await read(create(admin, randomUUID()))).id;
      await read(apply(contest, admin, "schedule"));
      await db.query(
        "update competition.contests set opens=clock_timestamp()-interval '1 minute', eligibility='campus' where id=$1",
        [contest],
      );
      const pending = await read(reserve(stranger));
      const { key } = await read(
        rpc("claim", stranger, { event_id: contest, file_id: pending.file }),
      );
      await db.query(
        "update competition.contests set closes=clock_timestamp()-interval '1 second' where id=$1",
        [contest],
      );
      async function* late() {
        yield { variant: "large", bytes: variant, width: 60, height: 40 };
        yield { variant: "original", bytes: original, width: 60, height: 40 };
      }
      assert.equal(
        await persistContestAttempt(pending.file, key, late()),
        false,
      );
      for (const name of ["large", "original"])
        await assert.rejects(objects.read(key, name), { code: "ENOENT" });
      assert.equal(await read(permit(pending.entry, "mine", stranger)), null);
      assert.equal(
        (
          await rpc("claim", stranger, {
            event_id: contest,
            file_id: pending.file,
          })
        ).status,
        400,
      );
      await read(apply(contest, admin, "cancel"));
      await read(apply(contest, admin, "archive"));
      assert.equal(await read(view("public", null)), null);
      assert.equal(
        (await read(view("student", stranger))).entries[0].ready,
        false,
      );
    },
  );
});
