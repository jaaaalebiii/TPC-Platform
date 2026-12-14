import test from "node:test";
import assert from "node:assert/strict";
import { setTimeout as pause } from "node:timers/promises";
import { database } from "../scripts/db.mjs";
import {
  auth,
  rest,
  identity,
  synthetic,
  inbox,
  profile,
  testAdmin,
} from "../scripts/synthetic.mjs";

const manage = (
  actor,
  target,
  expected_title,
  next_title,
  expected_status = "active",
  next_status = "active",
) =>
  rest("rpc/manage_member", actor.token, {
    target_id: target.id,
    expected_title,
    next_title,
    expected_status,
    next_status,
  });
async function data(path, user, payload, method) {
  const response = await rest(path, user?.token, payload, method);
  assert.ok(response.ok, path + " " + response.status);
  assert.match(
    response.headers.get("cache-control") ?? "",
    /private, no-store/,
  );
  return response.json();
}
const denied = async (request) => {
  const response = await request;
  assert.ok(
    [401, 403].includes(response.status),
    "Expected access denial, received " + response.status,
  );
};
const success = async (request) => {
  const response = await request;
  assert.ok(response.ok, "Unexpected status " + response.status);
};
const publicFields = [
  "username",
  "display_name",
  "bio",
  "interests",
  "instagram",
  "website",
];
const own = (user) =>
  "profiles?select=" +
  publicFields.join(",") +
  "&username=eq." +
  profile(user.id).username;

test("real local Supabase Auth, PostgREST and PostgreSQL", async (t) => {
  const db = database(true);
  await db.connect();
  t.after(() => db.end());
  const sql = (query, args) => db.query(query, args);
  const president = await testAdmin();
  assert.equal((await data("members", president))[0].title, "president");
  const a = await identity(),
    b = await identity();
  await t.test(
    "provider rejects outside domains, rejects changes and ignores role metadata",
    async () => {
      for (const suffix of [
        "sub.sitpune.edu.in",
        "sitpune.edu.in.invalid",
        "example.invalid",
      ]) {
        const email = "m2-rejected@" + suffix;
        await auth("otp", { email, create_user: true });
        assert.equal(
          (await sql("select id from auth.users where email=$1", [email]))
            .rowCount,
          0,
        );
      }
      const response = await fetch("http://127.0.0.1:55431/user", {
        method: "PUT",
        headers: {
          Authorization: "Bearer " + a.token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email: "other@example.invalid" }),
      });
      assert.equal(response.ok, false);
      const metadata = await fetch("http://127.0.0.1:55431/user", {
        method: "PUT",
        headers: {
          Authorization: "Bearer " + a.token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ data: { role: "president" } }),
      });
      assert.ok(metadata.ok);
      assert.equal((await data("members", a))[0].title, "student");
      await denied(rest("rpc/directory", a.token, {}));
    },
  );
  await t.test(
    "unverified accounts, cooldown, incorrect and expired OTP",
    async () => {
      const email = synthetic();
      await success(auth("otp", { email, create_user: true }));
      const code = await inbox(email);
      assert.match(code, /^\d{6}$/);
      assert.equal(
        (
          await sql(
            "select m.id from auth.users u join public.members m on u.id=m.id where email=$1",
            [email],
          )
        ).rowCount,
        0,
      );
      assert.equal(
        (await auth("otp", { email, create_user: true })).status,
        429,
      );
      const verify = (token) => auth("verify", { email, token, type: "email" });
      assert.equal(
        (await verify(code === "000000" ? "111111" : "000000")).ok,
        false,
      );
      await sql(
        "update auth.users set confirmation_sent_at=now()-interval '6 minutes' where email=$1",
        [email],
      );
      await sql(
        "update auth.one_time_tokens set created_at=now()-interval '6 minutes',expires_at=now()-interval '1 minute' where user_id=(select id from auth.users where email=$1)",
        [email],
      );
      const expired = await verify(code);
      assert.equal(expired.ok, false);
      assert.equal((await expired.json()).error_code, "otp_expired");
    },
  );
  await t.test(
    "private profiles, duplicate names, unsafe links, campus and opt-in public visibility",
    async () => {
      await success(rest("profiles", a.token, profile(a.id)));
      assert.equal(
        (
          await rest("profiles", b.token, {
            ...profile(b.id),
            username: profile(a.id).username,
          })
        ).status,
        409,
      );
      await denied(rest("profiles", b.token, { ...profile(b.id), id: a.id }));
      assert.deepEqual(await data(own(a), b), []);
      assert.deepEqual(await data(own(a)), []);
      assert.deepEqual(await data(own(a), president), []);
      await success(
        rest(own(a), b.token, { bio: "invalid ownership" }, "PATCH"),
      );
      assert.equal((await data(own(a), a))[0].bio, "Local fixture");
      assert.equal(
        (
          await rest(
            own(a),
            a.token,
            { website: "javascript:alert(1)" },
            "PATCH",
          )
        ).status,
        400,
      );
      await success(
        rest(
          own(a),
          a.token,
          { bio: "Changed", visibility: "campus" },
          "PATCH",
        ),
      );
      assert.equal((await data(own(a), b))[0].bio, "Changed");
      assert.deepEqual(await data(own(a)), []);
      await success(rest(own(a), a.token, { visibility: "public" }, "PATCH"));
      for (const viewer of [undefined, b]) {
        const [published] = await data(own(a), viewer);
        assert.equal(published.username, profile(a.id).username);
        assert.deepEqual(
          Object.keys(published).sort(),
          [...publicFields].sort(),
        );
        await denied(rest("profiles?select=*", viewer?.token));
        await denied(
          rest("profiles?select=username&" + "id=eq." + a.id, viewer?.token),
        );
        await denied(rest("profiles?select=visibility", viewer?.token));
      }
      await denied(rest("rpc/own_profile", undefined, {}));
      assert.deepEqual(await data("rpc/own_profile", b, {}), []);
      assert.equal(
        (await data("rpc/own_profile", a, {}))[0].visibility,
        "public",
      );
      await success(rest(own(a), a.token, { visibility: "private" }, "PATCH"));
      assert.deepEqual(await data(own(a)), []);
    },
  );
  await t.test(
    "direct PostgreSQL and REST writes cannot promote, forge audit or bypass RLS",
    async () => {
      await denied(rest("members", null));
      await denied(rest("rpc/directory", null, {}));
      await denied(rest("members", "invalid.jwt.signature"));
      await denied(
        rest("members?id=eq." + a.id, a.token, { title: "secretary" }, "PATCH"),
      );
      await denied(manage(a, a, "student", "president"));
      await denied(rest("audit_log", president.token, { actor: a.id }));
      assert.deepEqual(await data("audit_log", a), []);
      await sql("begin");
      try {
        await sql("set local role authenticated");
        await sql("select set_config('request.jwt.claims',$1,true)", [
          Buffer.from(b.token.split(".")[1], "base64url").toString(),
        ]);
        assert.equal(
          (
            await sql(
              "select username from public.profiles where username=$1",
              [profile(a.id).username],
            )
          ).rowCount,
          0,
        );
        assert.equal(
          (await sql("select id from public.members")).rows[0].id,
          b.id,
        );
        await assert.rejects(
          sql("update public.members set title='president' where id=$1", [
            b.id,
          ]),
          { code: "42501" },
        );
      } finally {
        await sql("rollback");
      }
      await assert.rejects(
        sql("select internal.bootstrap($1,'president')", [a.id]),
        /Bootstrap unavailable/,
      );
    },
  );
  await t.test(
    "all offices manage members equally, suspension and restoration revoke previous sessions",
    async () => {
      await success(manage(president, b, "student", "secretary"));
      for (const role of ["secretary", "treasurer"]) {
        assert.ok((await data("rpc/directory", b, {})).length);
        await success(manage(b, a, "student", "president"));
        await success(manage(b, a, "president", "student"));
        if (role === "secretary")
          await success(manage(president, b, "secretary", "treasurer"));
      }
      await success(
        manage(president, a, "student", "student", "active", "suspended"),
      );
      assert.deepEqual(await data("members", a), []);
      assert.deepEqual(await data(own(a), a), []);
      await success(manage(b, a, "student", "student", "suspended", "active"));
      assert.deepEqual(await data("members", a), []);
      assert.ok(
        (await data("audit_log?target=eq." + a.id, president)).length >= 6,
      );
    },
  );
  await t.test(
    "concurrent self-demotions leave exactly one administrator and rollback rejected audit entries",
    async () => {
      const responses = await Promise.all([
        manage(president, president, "president", "student"),
        manage(b, b, "treasurer", "student"),
      ]);
      assert.deepEqual(responses.map((r) => r.status).sort(), [204, 400]);
      const admins = (
        await sql(
          "select id from public.members where title<>'student' and status='active'",
        )
      ).rows;
      assert.equal(admins.length, 1);
      if (admins[0].id === b.id) {
        await success(manage(b, president, "student", "president"));
        await success(manage(b, b, "treasurer", "student"));
      }
      const before = await sql("select count(*) from public.audit_log");
      assert.equal(
        (
          await manage(
            president,
            president,
            "president",
            "president",
            "active",
            "suspended",
          )
        ).status,
        400,
      );
      assert.equal(
        (await manage(president, president, "president", "student")).status,
        400,
      );
      assert.deepEqual(
        (await sql("select count(*) from public.audit_log")).rows,
        before.rows,
      );
      await denied(rest("rpc/directory", b.token, {}));
    },
  );
  await t.test(
    "session expiration and logout invalidate access with an existing JWT",
    async () => {
      await sql(
        "update auth.sessions set not_after=now()-interval '1 second' where user_id=$1",
        [b.id],
      );
      assert.deepEqual(await data("members", b), []);
      const user = await identity();
      await success(auth("logout?scope=local", {}, user.token));
      assert.deepEqual(await data("members", user), []);
    },
  );
  await t.test(
    "refresh cannot extend an OTP session beyond one hour",
    async () => {
      const user = await identity();
      assert.equal((await data("members", user))[0].id, user.id);
      await sql(
        "update auth.sessions set created_at=now()-interval '61 minutes' where user_id=$1",
        [user.id],
      );
      assert.deepEqual(await data("members", user), []);
      const refresh = await auth("token?grant_type=refresh_token", {
        refresh_token: user.refreshToken,
      });
      assert.equal(refresh.status, 200);
      const refreshed = { ...user, token: (await refresh.json()).access_token };
      assert.deepEqual(await data("members", refreshed), []);
      await denied(rest("profiles", refreshed.token, profile(user.id)));
      await success(auth("logout?scope=local", {}, refreshed.token));
    },
  );
  await t.test(
    "provider bans serialize with office changes and owner recovery is audited",
    async () => {
      const replacement = await identity();
      const bannedSql = "update auth.users set banned_until=$1 where id=$2";
      const banUntil = new Date(Date.now() + 3600000);
      await assert.rejects(
        sql("select internal.recover_admin($1,'secretary','M2-TEST')", [
          replacement.id,
        ]),
        /zero eligible/,
      );
      await success(manage(president, b, "student", "treasurer"));
      const provider = database(true);
      await provider.connect();
      try {
        await provider.query("begin");
        await provider.query(bannedSql, [banUntil, b.id]);
        const changes = Promise.all([
          manage(president, president, "president", "student"),
          manage(
            president,
            president,
            "president",
            "president",
            "active",
            "suspended",
          ),
        ]);
        try {
          let waiting = false;
          for (let i = 0; i < 40; i++) {
            const {
              rows: [activity],
            } = await sql(`select count(*)::int as count from pg_stat_activity
            where usename='authenticator' and wait_event_type='Lock' and query like '%manage_member%'`);
            if (activity.count >= 1) {
              waiting = true;
              break;
            }
            await pause(25);
          }
          assert.ok(
            waiting,
            "A membership mutation must wait for the provider change",
          );
          await provider.query("commit");
          assert.deepEqual(
            (await changes).map((result) => result.status),
            [400, 400],
          );
        } finally {
          await provider.query("rollback");
          await changes;
        }
        await sql(bannedSql, [banUntil, president.id]);
        await denied(rest("rpc/directory", president.token, {}));
        await sql(bannedSql, [banUntil, replacement.id]);
        await assert.rejects(
          sql("select internal.recover_admin($1,'secretary','M2-TEST')", [
            replacement.id,
          ]),
          /Verified active student/,
        );
        await sql(bannedSql, [null, replacement.id]);
        const callable = await sql(
          "select has_function_privilege('authenticated','internal.recover_admin(uuid,public.office,text)','execute') as allowed",
        );
        assert.equal(callable.rows[0].allowed, false);
        await sql("select internal.recover_admin($1,'secretary','M2-TEST')", [
          replacement.id,
        ]);
        const {
          rows: [event],
        } = await sql(
          "select action,actor,operator_role,recovery_reference,new_title from public.audit_log where target=$1 order by id desc limit 1",
          [replacement.id],
        );
        assert.deepEqual(event, {
          action: "recovery",
          actor: null,
          operator_role: "postgres",
          recovery_reference: "M2-TEST",
          new_title: "secretary",
        });
        await denied(rest("rpc/directory", replacement.token, {}));
        const reauthenticated = await identity(replacement.email);
        assert.ok(
          (await data("rpc/directory", reauthenticated, {})).length > 0,
        );
        await assert.rejects(
          sql("select internal.recover_admin($1,'treasurer','M2-TEST')", [
            a.id,
          ]),
          /zero eligible/,
        );
      } finally {
        await provider.end();
        await sql(bannedSql, [null, president.id]);
        await sql(bannedSql, [null, b.id]);
        await sql(bannedSql, [null, replacement.id]);
        await sql(
          "update public.members set title='student' where id=any($1::uuid[])",
          [[b.id, replacement.id]],
        );
      }
    },
  );
});
