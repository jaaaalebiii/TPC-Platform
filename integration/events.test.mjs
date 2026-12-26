import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import sharp from "sharp";
import { database } from "../scripts/db.mjs";
import { identity, rest, testAdmin } from "../scripts/synthetic.mjs";

process.env.TPC_MEDIA_TEST = "1";
const { objects, variants, queryWorker, collectPhotos } =
  await import("../src/server/photo-storage.mjs");
const rpc = (name, user, payload) => rest("rpc/" + name, user?.token, payload);
const apply = (id, user, action, payload = {}) =>
  rpc("event_apply", user, { event_id: id, action, payload });
const read = async (request) => {
  const result = await request;
  assert.ok(
    result.ok,
    "Unexpected " +
      result.status +
      (result.ok ? "" : " " + (await result.text())),
  );
  return result.json();
};
const view = (scope, user, id = null) =>
  rpc("event_view", user, { scope, event_id: id });

test("events enforce lifecycle, capacity, FIFO and attendee privacy", async (t) => {
  const db = database(true);
  await db.connect();
  t.after(() => db.end());
  const admin = await testAdmin();
  async function member(label) {
    const actor = await identity();
    const username = "m6_" + actor.id.slice(0, 8);
    assert.ok(
      (
        await rest("profiles", actor.token, {
          username,
          display_name: label,
          visibility: "private",
        })
      ).ok,
    );
    return { ...actor, username };
  }
  const a = await member("Synthetic event participant A");
  const b = await member("Synthetic event participant B");
  const c = await member("Synthetic event participant C");
  const config = {
    title: "Synthetic M6 workshop " + randomUUID(),
    kind: "workshop",
    description: "Synthetic workshop details",
    venue: "Synthetic campus venue",
    schedule: "Introduction and practice",
    opens: new Date(Date.now() + 60000).toISOString(),
    deadline: new Date(Date.now() + 120000).toISOString(),
    starts: new Date(Date.now() + 180000).toISOString(),
    ends: new Date(Date.now() + 240000).toISOString(),
    capacity: 1,
    operation: randomUUID(),
  };
  let id, winner, waiter, poster, decoy;
  await t.test(
    "draft idempotency, poster eligibility, schedule and scoped permissions",
    async () => {
      assert.equal((await apply(null, a, "create", config)).status, 403);
      const [one, two] = await Promise.all([
        read(apply(null, admin, "create", config)),
        read(apply(null, admin, "create", config)),
      ]);
      assert.equal(one.id, two.id);
      id = one.id;
      assert.equal(await read(view("public", null, id)), null);
      assert.equal((await view("admin", a, id)).status, 403);
      assert.equal((await apply(id, a, "schedule")).status, 403);
      assert.equal((await apply(id, a, "register")).status, 400);
      const jpeg = await sharp({
        create: { width: 40, height: 30, channels: 3, background: "darkred" },
      })
        .webp()
        .toBuffer();
      async function publishPoster(caption, consent = false) {
        const reserved = await read(
          rpc("photo_reserve", a, {
            operation: randomUUID(),
            caption,
            category: "other",
            visibility: "public",
            sizes: [jpeg.length],
            hashes: [createHash("sha256").update(jpeg).digest("hex")],
          }),
        );
        const image = reserved.images[0].id;
        const { key } = await read(
          rpc("photo_claim", a, { post: reserved.id, image }),
        );
        for (const variant of Object.keys(variants))
          await objects.put(key, variant, jpeg);
        assert.equal(
          (
            await queryWorker(
              "select internal.photo_finish($1,$2,40,30,'{}'::jsonb) as saved",
              [image, key],
            )
          ).rows[0].saved,
          true,
        );
        assert.ok((await rpc("photo_publish", a, { post: reserved.id })).ok);
        if (consent)
          assert.ok(
            (
              await rpc("editorial_write", a, {
                action: "feature_consent",
                payload: { id: reserved.id, enabled: true },
              })
            ).ok,
          );
        return { id: reserved.id, image };
      }
      const unconsented = await publishPoster("Synthetic event poster");
      poster = unconsented.id;
      const approved = await publishPoster(
        "Synthetic unrelated consented photograph",
        true,
      );
      decoy = approved.id;
      let event = await read(view("admin", admin, id));
      assert.equal(
        (
          await apply(id, admin, "edit", {
            ...config,
            revision: event.revision,
            poster,
          })
        ).status,
        400,
      );
      assert.ok(
        (
          await rpc("editorial_write", a, {
            action: "feature_consent",
            payload: { id: poster, enabled: true },
          })
        ).ok,
      );
      event = await read(view("admin", admin, id));
      await read(
        apply(id, admin, "edit", {
          ...config,
          revision: event.revision,
          poster,
        }),
      );
      await read(apply(id, admin, "schedule"));
      assert.equal((await read(view("public", null, id))).poster_image, unconsented.image);
      assert.ok(
        (
          await rpc("editorial_write", a, {
            action: "feature_consent",
            payload: { id: poster, enabled: false },
          })
        ).ok,
      );
      assert.equal((await read(view("public", null, id))).poster_image, null);
      assert.equal((await apply(id, a, "register")).status, 400);
      await db.query(
        "update events.event set opens=clock_timestamp()-interval '1 minute' where id=$1",
        [id],
      );
    },
  );
  await t.test(
    "concurrent registration, duplicate prevention, FIFO cancellation and capacity changes",
    async () => {
      const [first, second] = await Promise.all([
        read(apply(id, a, "register")),
        read(apply(id, b, "register")),
      ]);
      assert.deepEqual([first.status, second.status].sort(), [
        "confirmed",
        "waitlisted",
      ]);
      winner = first.status === "confirmed" ? a : b;
      waiter = winner === a ? b : a;
      assert.deepEqual(await read(apply(id, winner, "register")), {
        status: "confirmed",
      });
      assert.equal((await read(apply(id, c, "register"))).status, "waitlisted");
      assert.equal((await read(view("student", waiter, id))).mine.position, 1);
      assert.equal((await read(view("student", c, id))).mine.position, 2);
      assert.ok((await apply(id, waiter, "withdraw")).ok);
      assert.equal(
        (await read(apply(id, waiter, "register"))).status,
        "waitlisted",
      );
      assert.equal((await read(view("student", c, id))).mine.position, 1);
      assert.equal((await read(view("student", waiter, id))).mine.position, 2);
      assert.ok((await apply(id, winner, "withdraw")).ok);
      assert.equal(
        (await read(view("student", c, id))).mine.status,
        "confirmed",
      );
      const detail = await read(view("admin", admin, id));
      await read(
        apply(id, admin, "edit", {
          ...config,
          opens: new Date(Date.now() - 60000).toISOString(),
          revision: detail.revision,
          capacity: 2,
        }),
      );
      assert.equal(
        (await read(view("student", waiter, id))).mine.status,
        "confirmed",
      );
      const current = await read(view("admin", admin, id));
      assert.equal(
        (
          await apply(id, admin, "edit", {
            ...config,
            revision: current.revision,
            capacity: 1,
          })
        ).status,
        400,
      );
      assert.equal(
        (
          await db.query(
            "select count(*)::int as n from events.registration where event=$1 and status='confirmed'",
            [id],
          )
        ).rows[0].n,
        2,
      );
    },
  );
  await t.test(
    "a registration waiting on the event lock observes the actual deadline",
    async () => {
      const blocker = database(true);
      await blocker.connect();
      try {
        await blocker.query("begin");
        await blocker.query(
          "select id from events.event where id=$1 for update",
          [id],
        );
        await blocker.query(
          "update events.event set deadline=clock_timestamp()+interval '350 milliseconds' where id=$1",
          [id],
        );
        const contender = apply(id, winner, "register");
        let waiting = false;
        for (let i = 0; i < 80 && !waiting; i++) {
          waiting = (
            await db.query(
              "select exists(select 1 from pg_stat_activity where wait_event_type='Lock' and query like '%event_apply%') as waiting",
            )
          ).rows[0].waiting;
          if (!waiting) await new Promise((resolve) => setTimeout(resolve, 15));
        }
        assert.ok(waiting);
        await new Promise((resolve) => setTimeout(resolve, 400));
        await blocker.query("commit");
        assert.equal((await contender).status, 400);
      } finally {
        await blocker.end();
      }
      assert.equal(
        (await read(view("student", winner, id))).mine.status,
        "cancelled",
      );
      assert.equal(
        (
          await apply(id, a, "attendance", {
            member: c.id,
            attendance: "present",
          })
        ).status,
        403,
      );
    },
  );
  await t.test(
    "committee-only attendee data, attendance, exports and archival",
    async () => {
      const publicEvent = await read(view("public", null, id));
      assert.equal(publicEvent.attendees, undefined);
      assert.equal(publicEvent.mine, null);
      assert.ok(!JSON.stringify(publicEvent).includes(c.username));
      const own = await read(view("student", c, id));
      assert.equal(own.attendees, undefined);
      assert.equal(
        (await rpc("event_export", c, { event_id: id })).status,
        403,
      );
      assert.equal(
        (await rpc("event_export", null, { event_id: id })).status,
        401,
      );
      assert.equal(
        (
          await apply(id, admin, "attendance", {
            member: c.id,
            attendance: "present",
          })
        ).status,
        400,
      );
      await db.query(
        "update events.event set deadline=clock_timestamp()-interval '2 seconds',starts=clock_timestamp()-interval '1 second' where id=$1",
        [id],
      );
      await read(
        apply(id, admin, "attendance", { member: c.id, attendance: "present" }),
      );
      assert.equal(
        (await read(view("student", c, id))).mine.attendance,
        "present",
      );
      assert.equal((await apply(id, c, "withdraw")).status, 400);
      const exported = await read(rpc("event_export", admin, { event_id: id }));
      assert.equal(
        exported.find((person) => person.username === c.username).attendance,
        "present",
      );
      assert.ok(exported.every((person) => !Object.hasOwn(person, "email")));
      await db.query(
        "update events.event set ends=clock_timestamp()-interval '1 millisecond' where id=$1",
        [id],
      );
      await read(apply(id, admin, "archive"));
      assert.equal(await read(view("public", null, id)), null);
      assert.equal((await read(view("student", c, id))).stage, "archived");
      assert.ok(
        (await read(view("admin", admin, id))).audit.some(
          (entry) => entry.action === "export",
        ),
      );
      if (poster) await rpc("photo_delete", a, { post: poster });
      if (decoy) await rpc("photo_delete", a, { post: decoy });
      await collectPhotos(Date.now() + 660000);
    },
  );
  await t.test(
    "all offices can schedule and cancel, without promoting waitlists after cancellation",
    async () => {
      let promotedRole = null;
      try {
        for (const role of ["secretary", "treasurer"]) {
          const response = await rpc("manage_member", admin, {
            target_id: a.id,
            expected_title: promotedRole ?? "student",
            next_title: role,
            expected_status: "active",
            next_status: "active",
          });
          assert.ok(response.ok);
          promotedRole = role;
          const office = await identity(a.email);
          const now = Date.now();
          const cfg = {
            ...config,
            title: "Synthetic " + role + " event",
            operation: randomUUID(),
            opens: new Date(now - 60000).toISOString(),
            deadline: new Date(now + 60000).toISOString(),
            starts: new Date(now + 120000).toISOString(),
            ends: new Date(now + 180000).toISOString(),
          };
          const event = (await read(apply(null, office, "create", cfg))).id;
          await read(apply(event, office, "schedule"));
          assert.equal(
            (await read(apply(event, b, "register"))).status,
            "confirmed",
          );
          assert.equal(
            (await read(apply(event, c, "register"))).status,
            "waitlisted",
          );
          await read(apply(event, office, "cancel"));
          assert.equal(
            (await read(view("student", b, event))).mine.status,
            "cancelled",
          );
          assert.equal(
            (await read(view("student", c, event))).mine.status,
            "cancelled",
          );
          await read(apply(event, office, "archive"));
          assert.equal(await read(view("public", null, event)), null);
        }
      } finally {
        if (promotedRole)
          assert.ok(
            (
              await rpc("manage_member", admin, {
                target_id: a.id,
                expected_title: promotedRole,
                next_title: "student",
                expected_status: "active",
                next_status: "active",
              })
            ).ok,
          );
      }
    },
  );
});
