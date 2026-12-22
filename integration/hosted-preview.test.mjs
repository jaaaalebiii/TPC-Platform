import test from "node:test";
import assert from "node:assert/strict";
import { database } from "../scripts/db.mjs";
import { auth, identity, synthetic } from "../scripts/synthetic.mjs";

test("beta gate denies direct database access for unlisted verified accounts", async () => {
  const outsider = await identity();
  const db = database(true);
  await db.connect();
  try {
    await db.query("begin");
    await db.query("update internal.beta_gate set enabled=true where singleton");
    const first = await db.query("select internal.provider_eligible($1) as eligible", [outsider.id]);
    assert.equal(first.rows[0].eligible, false);
    await db.query("insert into internal.beta_emails(email) values($1),($2),($3)", [outsider.email,
      synthetic("beta-a"), synthetic("beta-b")]);
    const second = await db.query("select internal.provider_eligible($1) as eligible", [outsider.id]);
    assert.equal(second.rows[0].eligible, true);
    await db.query("rollback");
    const unchanged = await db.query("select enabled from internal.beta_gate where singleton");
    assert.equal(unchanged.rows[0].enabled, false);
  } finally { await db.end(); }
});

test("database allowlist fails closed unless it contains exactly three addresses", async () => {
  const db = database(true);
  await db.connect();
  try {
    await db.query("begin");
    await db.query("update internal.beta_gate set enabled=true where singleton");
    const addresses = [synthetic("count-a"), synthetic("count-b"), synthetic("count-c"), synthetic("count-d")];
    await db.query("insert into internal.beta_emails(email) values($1),($2)", addresses.slice(0, 2));
    assert.equal((await db.query("select internal.beta_email_allowed($1) as allowed", [addresses[0]])).rows[0].allowed, false);
    await db.query("insert into internal.beta_emails(email) values($1)", [addresses[2]]);
    assert.equal((await db.query("select internal.beta_email_allowed($1) as allowed", [addresses[0]])).rows[0].allowed, true);
    await db.query("insert into internal.beta_emails(email) values($1)", [addresses[3]]);
    assert.equal((await db.query("select internal.beta_email_allowed($1) as allowed", [addresses[0]])).rows[0].allowed, false);
    await db.query("rollback");
  } finally { await db.end(); }
});

test("beta allowlist tables remain RLS-enabled and inaccessible to browser roles", async () => {
  const db = database(true);
  await db.connect();
  try {
    const result = await db.query(`select c.relrowsecurity,
      has_table_privilege('anon','internal.beta_emails','select') as anon_read,
      has_table_privilege('authenticated','internal.beta_emails','select') as member_read,
      has_function_privilege('authenticated','internal.beta_email_allowed(text)','execute') as member_check,
      has_database_privilege('tpc_photo_worker','postgres','connect') as worker_connect,
      has_table_privilege('tpc_photo_worker','public.photo_posts','select') as worker_table_read
      from pg_class c where c.oid='internal.beta_emails'::regclass`);
    assert.equal(result.rows[0].relrowsecurity, true);
    assert.equal(result.rows[0].anon_read, false);
    assert.equal(result.rows[0].member_read, false);
    assert.equal(result.rows[0].member_check, false);
    assert.equal(result.rows[0].worker_connect, true);
    assert.equal(result.rows[0].worker_table_read, false);
  } finally { await db.end(); }
});

test("Auth signup trigger allows only an identity in an exact three-address gate", async () => {
  const approved = synthetic("beta-approved");
  const denied = synthetic("beta-denied");
  const approvedPeers = [synthetic("beta-peer-a"), synthetic("beta-peer-b")];
  const db = database(true);
  await db.connect();
  try {
    await db.query("update internal.beta_gate set enabled=true where singleton");
    await db.query("insert into internal.beta_emails(email) values($1),($2),($3)", [approved, ...approvedPeers]);
    const admitted = await auth("otp", { email: approved, create_user: true });
    assert.equal(admitted.ok, true, "approved synthetic identity should pass the database Auth trigger");
    const rejected = await auth("otp", { email: denied, create_user: true });
    assert.equal(rejected.ok, false, "unlisted synthetic identity should be rejected by the database Auth trigger");
    const rows = await db.query("select count(*)::int as n from auth.users where email=$1", [denied]);
    assert.equal(rows.rows[0].n, 0, "rejected identity must not persist in Auth");
  } finally {
    await db.query("update internal.beta_gate set enabled=false where singleton");
    await db.query("delete from internal.beta_emails where email=$1 or email=$2 or email=$3", [approved, ...approvedPeers]);
    await db.end();
  }
});
