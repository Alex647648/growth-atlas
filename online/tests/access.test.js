import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/index.js";
const host = "https://demo.test";
const header = {
  "content-type": "application/json",
  origin: host,
  "x-atlas-view": "1",
};
const owner = {
  "oai-authenticated-user-id": "owner",
  "oai-authenticated-user-email": "owner@example.org",
};
const guest = {
  "oai-authenticated-user-id": "guest",
  "oai-authenticated-user-email": "guest@example.org",
};
function setup() {
  const data = new Map();
  let revision = 0;
  const env = {
    ATLAS_OWNER: owner["oai-authenticated-user-email"],
    BUCKET: {
      async get(k) {
        if (data.has(k))
          return Object.assign(new Response(data.get(k).body), {
            etag: data.get(k).etag,
          });
      },
      async put(k, body, opts = {}) {
        if (opts.onlyIf && data.get(k)?.etag !== opts.onlyIf.etagMatches)
          return null;
        data.set(k, { body, ...opts, key: k, etag: String(++revision) });
        return data.get(k);
      },
      async list({ prefix }) {
        return {
          objects: [...data.values()].filter((o) => o.key.startsWith(prefix)),
        };
      },
      async delete(k) {
        data.delete(k);
      },
    },
  };
  const cards = ["1", "2"].map((uid) => ({
    uid,
    key: uid.repeat(64),
    handle: "user" + uid,
  }));
  env.BUCKET.put("data/board", JSON.stringify({ cards }));
  for (const c of cards)
    env.BUCKET.put(
      "data/" + c.key,
      JSON.stringify({
        uid: c.uid,
        clips: [{ id: "123456789012", sku: "confidential" }],
        report: { n: 1 },
        privateReview: { secret: "internal" },
      }),
    );
  const call = async (path, body = {}, h = {}) => {
    const r = await worker.fetch(
      new Request(host + "/api/" + path, {
        method: "POST",
        headers: { ...header, ...h },
        body: JSON.stringify(body),
      }),
      env,
    );
    assert.match(r.headers.get("cache-control"), /no-store/);
    return { code: r.status, ...(await r.json()) };
  };
  const make = (
    report = false,
    email = guest["oai-authenticated-user-email"],
  ) => call("grant", { uid: "1", days: 3, report, email }, owner);
  return { env, data, call, make };
}
test("only owner can manage, same-origin check required, no anonymous index", async () => {
  const { call } = setup();
  for (const h of [{}, guest, { ...owner, origin: "https://example.org" }])
    for (const path of [
      "board",
      "account",
      "grants",
      "grant",
      "revoke",
      "play",
    ])
      assert.equal((await call(path, {}, h)).code, 403);
  assert.equal((await call("board", {}, owner)).cards.length, 2);
  assert.ok((await call("account", { uid: "1" }, owner)).privateReview);
});
test("link scope, viewer redaction, report option and revocation", async () => {
  const { call, make } = setup();
  for (const report of [true, false]) {
    const { ticket } = await make(report);
    assert.equal(ticket.length, 64);
    const cards = (await call("board", { ticket }, guest)).cards;
    assert.deepEqual(cards, [{ uid: "1", handle: "user1" }]);
    const entry = await call("account", { uid: "1", ticket }, guest);
    assert.equal(!!entry.report, report);
    assert.doesNotMatch(
      JSON.stringify(entry),
      /privateReview|confidential|internal/,
    );
    for (const path of ["grants", "grant", "revoke", "account", "play"])
      assert.equal((await call(path, { uid: "2", ticket }, guest)).code, 403);
    const { list } = await call("grants", {}, owner);
    assert.equal(list.length, 1);
    assert.ok(!JSON.stringify(list).includes(ticket));
    assert.equal((await call("revoke", { key: list[0].key }, owner)).code, 200);
    assert.equal((await call("check", { ticket }, guest)).code, 403);
  }
});
test("pin optional viewer email, enforce expiry, reject changed versions", async () => {
  const { make, call, data } = setup();
  assert.equal((await make(false, "")).code, 400);
  const { ticket } = await make(false, guest["oai-authenticated-user-email"]);
  assert.equal((await call("board", { ticket })).code, 403);
  assert.equal((await call("check", { ticket }, guest)).code, 200);
  assert.equal(
    (
      await call(
        "check",
        { ticket },
        { ...guest, "oai-authenticated-user-email": "other@example.org" },
      )
    ).code,
    403,
  );
  const g = [...data.values()].find((x) => x.key.startsWith("grants/"));
  g.body = JSON.stringify({ ...JSON.parse(g.body), expires: 1 });
  assert.equal((await call("check", { ticket }, guest)).code, 403);
  const another = await make();
  data.get("data/board").body = JSON.stringify({
    cards: [{ uid: "1", key: "other" }],
  });
  assert.equal(
    (await call("board", { ticket: another.ticket }, guest)).code,
    403,
  );
});

import { runCollection } from "../worker/collect.js";
const link = "https://www.tiktok.com/@sample";
function sample(day = 1) {
  return {
    profile: {
      handle: "sample",
      name: "Sample",
      uid: "3",
      bio: "how to",
      stamp: "2026-01-0" + day + "T12:00:00Z",
      followers: day * 100,
    },
    source: "fixture",
    samples: [
      {
        id: "123456789012",
        caption: "guide",
        views: day * 3,
        sku: "private-sku",
        pic: day === 1 ? "old-pic" : "",
        detail: true,
        internal: "not-visible",
      },
      { id: "12345678902" + day, caption: "clip", views: 100, detail: true },
    ],
  };
}
test("owner collection, live & frozen grants, restricted data and snapshots", async (t) => {
  const { call, env, data } = setup();
  env.ATLAS_READER_URL = "https://reader.vercel.app/api/read";
  env.ATLAS_READER_KEY = "test";
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (target, options) => {
    assert.equal(target, env.ATLAS_READER_URL);
    assert.equal(options.headers["x-atlas-key"], "test");
    assert.equal(JSON.parse(options.body).link, link);
    return Response.json(sample(++calls));
  });
  assert.equal((await call("collect", { link }, guest)).code, 403);
  assert.equal((await call("collect", { link }, {})).code, 403);
  assert.equal(
    (
      await call(
        "collect",
        { link: "https://www.tiktok.com.invalid/@sample" },
        owner,
      )
    ).code,
    400,
  );
  assert.equal(
    (await call("collect", { link: link + "?tracking=secret" }, owner)).added,
    2,
  );
  const oldCard = JSON.parse(data.get("data/board").body).cards[0];
  const oldObject = data.get("data/" + oldCard.key);
  const old = JSON.parse(oldObject.body);
  old.privateReview.notes = [["internal", "private-note"]];
  oldObject.body = JSON.stringify(old);
  const grant = async (live, report) => ({
    ticket: (
      await call(
        "grant",
        { uid: "3", days: 1, email: "guest@example.org", report, live },
        owner,
      )
    ).ticket,
  });
  const live = await grant(true, true),
    fixed = await grant(false, false);
  const before = await call("check", live, guest);
  assert.equal((await call("collect", { link, ...live }, guest)).code, 403);
  assert.equal((await call("collect", { link }, owner)).added, 1);
  assert.equal(calls, 2);
  assert.notEqual((await call("check", live, guest)).revision, before.revision);
  assert.equal((await call("check", fixed, guest)).revision, before.revision);
  const latest = await call("account", { ...live, uid: "3" }, guest);
  assert.equal(latest.clips.length, 3);
  assert.equal(latest.clips[0].pic, "old-pic");
  assert.equal(latest.clips[2].featured, false);
  assert.ok(latest.report.sections.length >= 10);
  assert.doesNotMatch(
    JSON.stringify(latest),
    /private-note|private-sku|not-visible|previous|privateReview/,
  );
  assert.equal((await call("board", live, guest)).cards.length, 1);
  const same = await call("account", { ...fixed, uid: "3" }, guest);
  assert.equal(same.clips.length, 2);
  assert.equal(same.report, undefined);
  const current = await call("account", { uid: "3" }, owner);
  assert.equal(current.privateReview.notes[0][1], "private-note");
  assert.equal(current.privateReview.captures.length, 1);
  assert.equal(current.previous.key, oldCard.key);
  assert.equal((await call("board", {}, owner)).cards.length, 3);
});
test("invalid, stale or mixed-identity results never replace the index", async () => {
  const { data, env } = setup();
  await runCollection(env, link, () => sample(2));
  const before = data.get("data/board");
  for (const bad of [
    sample(1),
    { ...sample(3), samples: [] },
    { ...sample(3), profile: { ...sample(3).profile, uid: "4" } },
  ]) {
    await assert.rejects(runCollection(env, link, () => bad));
    assert.equal(data.get("data/board"), before);
  }
});
test("concurrent collectors preserve both cards", async () => {
  const { env, call } = setup();
  await Promise.all([
    runCollection(env, link, () => sample()),
    runCollection(env, link + "x", () => ({
      ...sample(),
      profile: { ...sample().profile, uid: "4", handle: "samplex" },
    })),
  ]);
  assert.equal((await call("board", {}, owner)).cards.length, 4);
});

test("research workspace excludes visitors, protects edits and shares writes across both owner UIs", async (t) => {
  const { env, call, make, data } = setup();
  const db = {
    mode: "local",
    version: 1,
    accounts: [],
    flows: [],
    transfers: [],
    tests: [],
  };
  env.ATLAS_READER_URL = "https://reader.vercel.app/api/read";
  env.ATLAS_READER_KEY = "test";
  env.BUCKET.head = async (k) => data.get(k);
  await env.BUCKET.put(
    "research/workspace",
    JSON.stringify({ db, revision: "initial" }),
  );
  const { ticket } = await make();
  for (const op of ["workspace", "save", "status", "sync"]) {
    for (const h of [{}, guest])
      assert.equal((await call("studio/" + op, { ticket }, h)).code, 403);
    assert.equal((await call("studio/" + op, { ticket }, owner)).code, 403);
  }
  for (const path of [
    "/studio",
    "/studio.js",
    "/studio.css",
    "/media/user1/avatar/picture",
  ]) {
    const r = await worker.fetch(
      new Request(host + path, { headers: guest }),
      env,
    );
    assert.equal(r.status, 403);
  }
  assert.equal(
    (
      await call(
        "studio/save",
        { db: { ...db, mode: "demo" }, rev: "initial" },
        owner,
      )
    ).code,
    400,
  );
  t.mock.method(globalThis, "fetch", async () => {
    const data = sample(1);
    data.profile.verified = false;
    for (const item of data.samples)
      Object.assign(item, {
        sku: "",
        published: "",
        photo: false,
        ad: false,
        region: "",
      });
    return Response.json(data);
  });
  const got = await call("collect", { link }, owner);
  assert.equal(got.account, "tk-3");
  const next = await call("studio/workspace", {}, owner);
  assert.equal(next.db.accounts[0].profile.archive.length, 2);
  assert.equal(next.db.accounts[0].posts.length, 2);
  assert.equal(
    (await call("studio/save", { db, rev: "initial" }, owner)).code,
    409,
  );
  next.db.accounts[0].notes.hook = "owner-only";
  const saved = await call(
    "studio/save",
    { db: next.db, rev: next.revision },
    owner,
  );
  assert.equal(saved.code, 200);
  assert.equal(saved.dirty, true);
  const ownerEntry = await call("account", { uid: "3" }, owner);
  assert.match(JSON.stringify(ownerEntry.privateReview), /owner-only/);
  const grant = await call(
    "grant",
    { uid: "3", days: 1, email: "guest@example.org", live: true, report: true },
    owner,
  );
  const redacted = await call(
    "account",
    { uid: "3", ticket: grant.ticket },
    guest,
  );
  assert.doesNotMatch(JSON.stringify(redacted), /owner-only|privateReview/);
});

import { measure } from "../worker/growth.js";
test("daily growth uses overlapping works, retains unknowns and flags link changes", () => {
  const before = {
    stamp: "2026-12-01T18:00:00Z",
    followers: 1000,
    total: 1,
    mid: 100,
  };
  const old = { clips: [{ id: "1", views: 10 }] };
  const entry = {
    clips: [
      { id: "1", views: 40 },
      { id: "2", views: 250000 },
    ],
  };
  const h = measure(
    {
      stamp: "2026-12-02T18:00:00Z",
      followers: 1120,
      total: 2,
      link: "https://example.org",
    },
    entry,
    before,
    old,
  );
  assert.equal(h.windows[1].views, 30);
  assert.equal(h.windows[1].followers, 120);
  assert.equal(h.prev.added, 1);
  assert.equal(h.prev.likes, null);
  assert.equal(h.windows[7], null);
  assert.equal(h.windows[30], null);
  assert.equal(h.alerts.length, 3);
});
test("automation requires dedicated service credentials and receipt never confirms a newer version", async () => {
  const { call, env } = setup();
  const key = "a".repeat(64);
  env.ATLAS_JOB_DIGEST = Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key)),
    ),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
  const run = (path, body = {}, headers = {}) =>
    worker.fetch(
      new Request(host + "/jobs/" + path, {
        method: "POST",
        headers: { "x-atlas-job": key, ...headers },
        body: JSON.stringify(body),
      }),
      env,
    );
  const db = {
    mode: "local",
    version: 1,
    accounts: [],
    tests: [],
    transfers: [],
    flows: [],
  };
  await env.BUCKET.put(
    "research/workspace",
    JSON.stringify({ db, revision: "r1", githubSha: "f".repeat(40) }),
  );
  for (const extra of [
    owner,
    guest,
    { origin: host },
    { "x-atlas-job": "b".repeat(64) },
  ])
    assert.equal((await run("snapshot", {}, extra)).status, 403);
  const { revision, expected } = await (await run("plan")).json();
  assert.equal((await run("object", { key: "../grants" })).ok, false);
  assert.equal((await run("commerce", { rows: [{ id: "feed-t" }] })).ok, false);
  assert.equal(
    (
      await run("ack", {
        revision,
        expected,
        sha: "e".repeat(40),
        commit: "a".repeat(40),
      })
    ).ok,
    true,
  );
  assert.equal((await call("studio/status", {}, owner)).dirty, false);
  await call("studio/save", { rev: "r1", db }, owner);
  assert.equal((await call("studio/status", {}, owner)).dirty, true);
  assert.equal(
    (
      await run("ack", {
        revision,
        expected,
        sha: "b".repeat(40),
        commit: "a".repeat(40),
      })
    ).ok,
    false,
  );
});
test("chat tools permit only the owner to read growth, redacted reports or submit links", async () => {
  const { env } = setup();
  const mcp = (method, name, headers = {}, args = {}) =>
    worker.fetch(
      new Request(host + "/mcp", {
        method: "POST",
        headers,
        body: JSON.stringify({
          method,
          id: 1,
          params: { name, arguments: args },
        }),
      }),
      env,
    );
  assert.equal((await (await mcp("tools/list")).json()).result.tools.length, 3);
  for (const name of ["growth_watch", "account_report", "collect_tiktok"])
    for (const h of [{}, guest, { ...owner, origin: host }])
      assert.equal((await mcp("tools/call", name, h)).status, 403);
  const r = await (
    await mcp("tools/call", "account_report", owner, { handle: "user1" })
  ).json();
  assert.equal(r.result.isError, false);
  assert.doesNotMatch(JSON.stringify(r), /privateReview|internal|confidential/);
  assert.equal(
    (
      await (
        await mcp("tools/call", "collect_tiktok", owner, {
          link: "https://invalid.test",
        })
      ).json()
    ).result.isError,
    true,
  );
});
