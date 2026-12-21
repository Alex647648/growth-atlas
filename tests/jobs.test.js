import { test } from "node:test";
import assert from "node:assert/strict";
import { jobRequest } from "../online/worker/jobs.js";
import { Account, empty, finance } from "../src/model.js";
import { runCollection } from "../online/worker/collect.js";
import { itemRow } from "../collector/lib/tiktok.js";
const a = Account.parse({
  id: "a",
  name: "name",
  platform: "TikTok",
  handle: "creator",
  area: "UK",
  niche: "test",
  date: "2026-01-01",
  routes: [
    {
      id: "r",
      status: "落地已核",
      type: "独立站",
      path: "link",
      date: "2026-01-01",
    },
  ],
});
function env() {
  const store = new Map();
  store.set("research/workspace", {
    db: { ...empty(), accounts: [a] },
    revision: "initial",
  });
  store.set("data/board", { cards: [] });
  return {
    store,
    BUCKET: {
      async get(k) {
        if (store.has(k))
          return { etag: k, json: () => structuredClone(store.get(k)) };
      },
      async put(k, raw) {
        store.set(k, JSON.parse(raw));
        return true;
      },
    },
  };
}
test("approved aggregates upsert without duplicate attribution or overwriting manual flows", async () => {
  const e = env(),
    row = {
      id: "feed-123",
      account: "a",
      route: "r",
      orders: 2,
      visits: 10,
      gmv: 155,
      source: "authorized",
      start: "2026-01-01",
      end: "2026-01-01",
      model: "自营",
      currency: "USD",
      campaign: "c1",
    };
  const sync = (rows) => jobRequest(e, "commerce", { rows });
  await sync([row]);
  const snap = () => jobRequest(e, "snapshot", {});
  const one = await snap();
  assert.equal(finance(one.db.flows[0]).cvr, 0.2);
  await sync([row]);
  assert.equal((await snap()).board.researchKey, one.board.researchKey);
  await sync([{ ...row, gmv: 100 }]);
  for (const bad of [
    { id: "manual" },
    { route: "no" },
    { id: "feed-2" },
    { source: "" },
    { orders: null },
    { approved: 5 },
    { campaign: "swapped" },
  ])
    await assert.rejects(sync([{ ...row, ...bad }]));
  await assert.rejects(sync([row, row]));
  const next = await snap();
  assert.equal(next.db.flows.length, 1);
  assert.equal(next.db.flows[0].gmv, 100);
});
test("verified official play count wins and absent stats remain unknown", () => {
  const r = itemRow(
    { id: "11", playCount: 43 },
    { id: "11", author: { id: "1", unique_id: "x" }, play_count: 52 },
    { id: "1", uniqueId: "x" },
  );
  assert.equal(r.views, 43);
  assert.equal(r.likes, null);
});
test("partial refresh carries previously verified detail with timestamp; no spurious growth", async () => {
  const e = env(),
    p = {
      id: "111111111111",
      caption: "test",
      detail: true,
      likes: 100,
      views: 800,
      sku: "",
      pic: "cached",
      tiny: "small",
    };
  const capture = (day) => ({
    profile: {
      uid: "1",
      handle: "creator",
      stamp: "2026-01-0" + day + "T01:00:00Z",
      followers: day === 1 ? 100 : null,
      bio: "",
    },
    samples: [
      day === 1
        ? p
        : { ...p, views: 900, likes: null, detail: false, pic: "", tiny: "" },
    ],
  });
  for (const day of [1, 2])
    await runCollection(e, "https://www.tiktok.com/@creator", () =>
      capture(day),
    );
  const b = e.store.get("data/board"),
    entry = e.store.get("data/" + b.cards[0].key);
  assert.equal(entry.clips[0].likes, 100);
  assert.equal(entry.clips[0].detailStamp, capture(1).profile.stamp);
  assert.equal(b.health["1"].windows[1].followers, null);
  assert.equal(b.health["1"].windows[1].views, 100);
  assert.equal(b.cards[0].thumbs[0].pic, "small");
});
test("verified extra works are archived and deduplicated outside the selected report", async () => {
  const e = env();
  const cap = {
    profile: {
      uid: "42",
      handle: "creator",
      stamp: "2026-01-01T00:00:00Z",
      bio: "",
    },
    samples: [{ id: "111111111111", caption: "example", views: 1 }],
    extra: [
      { id: "222222222222", caption: "archive", detail: true, views: 520 },
    ],
  };
  const collect = () =>
    runCollection(e, "https://www.tiktok.com/@creator", () => cap);
  assert.equal((await collect()).added, 2);
  cap.profile.stamp = "2026-01-02T00:00:00Z";
  cap.extra[0].views = 540;
  const second = await collect();
  assert.equal(second.added, 0);
  const b = e.store.get("data/board"),
    entry = e.store.get("data/" + b.cards[0].key);
  assert.equal(entry.clips[1].views, 540);
  assert.equal(entry.clips[1].featured, false);
  assert.equal(entry.report.mid, 1);
  cap.extra[0].id = cap.samples[0].id;
  await assert.rejects(collect(), /核验/);
});
