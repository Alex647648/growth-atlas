// Offline integrity audit. Never prints raw research or account identifiers.
import fs from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { Workspace, median } from "../src/model.js";
if (!process.argv[2]) throw Error("Expected path to a private checkout");
const load = (p, digest) => {
  const raw = gunzipSync(
    fs.readFileSync(path.resolve(process.argv[2], p + ".json.gz")),
  );
  if (digest)
    assert.equal(createHash("sha256").update(raw).digest("hex"), digest);
  return JSON.parse(raw);
};
const db = Workspace.parse(load("atlas")),
  board = load("private-board/board");
assert.equal(db.mode, "local");
const ids = new Set(),
  sum = {
    accounts: board.cards.length,
    works: 0,
    avatars: 0,
    covers: 0,
    detail: 0,
    reports: 0,
    research: 0,
    alerts: 0,
    observed: Object.keys(board.health || {}).length,
    failed: Object.keys(board.failures || {}).length,
    flows: db.flows.length,
  };
for (const c of board.cards) {
  assert(/^[0-9a-f]{64}$/.test(c.key) && !ids.has(c.uid));
  ids.add(c.uid);
  const entry = load("private-board/" + c.key, c.key);
  assert.equal(entry.uid, c.uid);
  const a = db.accounts.find((a) => a.profile?.uid === c.uid);
  assert(a, "Missing research profile");
  sum.research += a.posts.length;
  for (const key of [
    "stamp",
    "handle",
    "followers",
    "likes",
    "published",
    "following",
  ])
    assert.equal(a.profile[key], c[key]);
  assert.equal(a.followers, c.followers);
  const rows = new Map(a.profile.archive.map((p) => [p.id, p]));
  assert.equal(rows.size, c.total);
  assert.equal(entry.clips.length, c.total);
  for (const x of entry.clips) {
    const p = rows.get(x.id);
    assert(p, "Missing work");
    assert.equal(x.views, p.views);
    rows.delete(x.id);
    sum.works++;
    sum.covers += +!!x.pic;
    sum.detail += +!!x.detail;
  }
  const featured = entry.clips.filter((x) => x.featured);
  const selected = featured.length ? featured : entry.clips;
  assert.equal(entry.report.mid, median(selected.map((x) => x.views)));
  assert.equal(c.mid, entry.report.mid);
  assert(entry.report.sections.length > 0);
  sum.reports++;
  sum.avatars += +!!entry.avatar;
  sum.alerts += +!!board.health?.[c.uid]?.alerts?.length;
}
console.log(sum);
