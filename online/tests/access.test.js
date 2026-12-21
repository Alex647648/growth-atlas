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
  const env = {
    ATLAS_OWNER: owner["oai-authenticated-user-email"],
    BUCKET: {
      async get(k) {
        if (data.has(k)) return new Response(data.get(k).body);
      },
      async put(k, body, opts = {}) {
        data.set(k, { body, ...opts, key: k });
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
