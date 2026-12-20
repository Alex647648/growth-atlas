import { test } from "node:test";
import assert from "node:assert/strict";
import {
  Workspace,
  finance,
  median,
  rate,
  stats,
  snapshot,
  encode,
  decode,
  fit,
  lift,
} from "../src/model.js";
import { demo } from "../src/demo.js";
import { readCSV, csv } from "../src/data.js";
test("ignore missing counts, retain zero observations", () => {
  assert.equal(median([0, 10, null]), 5);
  assert.equal(median([]), null);
  assert.equal(rate(0, 5), 0);
  assert.equal(rate(1, 0), null);
});
test("pinned posts and other windows do not inflate recent baseline", () => {
  const s = stats({
    posts: [
      ...[10, 20, 70].map((views) => ({
        group: "近期",
        views,
        window: "累计",
      })),
      { group: "置顶", views: 800, window: "累计" },
      { group: "近期", views: 500, window: "24h" },
    ],
  });
  assert.equal(s.mid, 20);
  assert.equal(s.trim, 15);
  assert.equal(s.top, 0.7);
  assert.equal(s.share, null);
});
test("profit requires all costs and uses correct revenue basis", () => {
  const f = demo().flows[0];
  assert.equal(finance(f).profit, 4085);
  assert.equal(finance({ ...f, cogs: null }).profit, null);
  assert.equal(
    finance({ ...f, model: "佣金 / 服务", revenue: 10000 }).profit,
    -820,
  );
});
test("reject broken references, duplicates and unsafe links", () => {
  for (const fn of [
    (db) => (db.flows[0].route = "missing"),
    (db) => (db.accounts[0].url = "javascript:void(0)"),
    (db) => db.accounts.push(db.accounts[0]),
    (db) => (db.tests[0].transfer = "unknown"),
  ]) {
    const db = demo();
    fn(db);
    assert.throws(() => Workspace.parse(db));
  }
});
test("post observation key includes the window", () => {
  let d = demo(),
    [p, q] = d.accounts[0].posts;
  p.url = q.url = "https://example.com/post/1";
  assert.throws(() => Workspace.parse(d));
  q.window = "24h";
  Workspace.parse(d);
});
test("public projection never includes internal properties", () => {
  const a = demo().accounts[0];
  a.notes.limit = "INTERNAL";
  const v = decode(encode({ ...snapshot(a, "可公开"), secret: 1 }));
  assert.equal(v.insight, "可公开");
  for (const key of [
    "notes",
    "evidence",
    "posts",
    "routes",
    "handle",
    "secret",
  ])
    assert.equal(key in v, false);
});
test("long product identifiers survive CSV, invalid rows fail", () => {
  const post = demo().accounts[0].posts[0];
  post.sku = "1732867989146538337";
  assert.equal(readCSV(csv([post]))[0].sku, post.sku);
  assert.throws(() => readCSV("group,views\n近期,-1"));
  assert.throws(() => readCSV("group,url\n近期,javascript:test"));
});
test("zero migration gate and reverse metric", () => {
  assert.equal(fit({ scores: [4, 4, 4, 4, 0] }), "先补条件");
  assert.equal(lift({ a: 2, b: 1, direction: "降低" }), 0.5);
  assert.equal(lift({ a: 0, b: 3 }), null);
});
import { flowSheet, readFlows } from "../src/data.js";
test("channel template keeps missing amounts unknown", () => {
  let a = demo().accounts[0];
  let sheet = flowSheet(a);
  assert.throws(() => readFlows(sheet, a));
  sheet = sheet.replace(",,,自营", ",授权汇总,,自营");
  const [f] = readFlows(sheet, a);
  assert.equal(f.route, a.routes[0].id);
  assert.equal(f.views, null);
  assert.equal(finance(f).profit, null);
});
