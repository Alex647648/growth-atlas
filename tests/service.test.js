import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Store } from "../server/store.js";
import { PrivateRepo } from "../server/cloud.js";
import {
  parseInput,
  resolveAccount,
  parseEmbed,
  itemRow,
  products,
} from "../server/tiktok.js";
import { analysis, mergeCapture } from "../src/automatic.js";
import { Capture, Workspace, empty } from "../src/model.js";
const h = "example.test",
  url = "https://www.tiktok.com/@" + h;
const capture = Capture.parse({
  uid: "54321",
  handle: h,
  url,
  name: "Synthetic",
  bio: "",
  link: "",
  origin: "Test",
  followers: 400,
  stamp: "2026-12-20T20:00:00.000Z",
  warnings: [],
  samples: [10, 80, 30, 40].map((views, i) => ({
    id: "123456789012345678" + i,
    caption: "Demo #nails",
    published: "",
    ad: false,
    detail: false,
    region: "",
    sku: "",
    photo: false,
    views,
  })),
});
test("TikTok-only redirect boundary and query removal", async () => {
  assert.deepEqual(parseInput(url + "?_t=unneeded").handle, h);
  assert.equal(
    (
      await resolveAccount(
        "https://vm.tiktok.com/test1234/",
        async () =>
          new Response(null, { status: 301, headers: { location: url } }),
      )
    ).handle,
    h,
  );
  for (const input of [
    "http://www.tiktok.com/@name",
    "https://tiktok.com.evil.invalid/@name",
    "https://user@tiktok.com/@name",
    "https://tiktok.com:82/@name",
  ])
    assert.throws(() => parseInput(input));
  await assert.rejects(
    resolveAccount(
      "https://vm.tiktok.com/test1234/",
      async () =>
        new Response(null, {
          status: 301,
          headers: { location: "https://example.com/hello" },
        }),
    ),
  );
});
test("private and unrelated creators cannot enter the sample", () => {
  const html = (u) =>
    '<script id="__FRONTITY_CONNECT_STATE__">' +
    JSON.stringify({
      source: {
        data: {
          p: {
            userInfo: { uniqueId: h, id: "1", ...u },
            videoList: [{ authorUniqueId: "wrong", id: "123456789012" }],
          },
        },
      },
    }) +
    "</script>";
  assert.throws(() => parseEmbed(html({ privateAccount: true }), h));
  assert.equal(parseEmbed(html({}), h).posts.length, 0);
  assert.equal(
    itemRow(
      { id: "12", playCount: 33 },
      { id: "12", author: { id: "2", unique_id: h }, play_count: 222 },
      { id: "1", uniqueId: h },
    ).views,
    33,
  );
  assert.equal(
    products([
      {
        component_key: "anchor_complex_shop",
        extra: '[{"id":"1732867989146538337"}]',
      },
    ]),
    "1732867989146538337",
  );
});
test("fresh captures update without overwriting manual evidence or inventing early posts", () => {
  const db = mergeCapture(empty(), capture);
  const a = db.accounts[0];
  a.notes.hook = "人工核验";
  a.posts[0].group = "早期";
  a.posts[0].views = 2;
  const second = structuredClone(capture);
  second.followers = 555;
  second.samples[0].views = 450;
  const result = mergeCapture(db, second);
  assert.equal(result.accounts.length, 1);
  const b = result.accounts[0];
  assert.equal(b.posts.length, 4);
  assert.equal(b.scans.length, 2);
  assert.equal(b.posts[0].views, 2);
  assert.equal(b.notes.hook, "人工核验");
  assert.equal(b.history.length, 2);
  assert.equal(analysis(capture).mid, 35);
  assert.equal(analysis(capture).trim, 30);
  assert.throws(() => mergeCapture(db, { ...capture, uid: "99" }));
});
test("private gate blocks public repository before writing", async () => {
  let calls = 0;
  const api = new PrivateRepo("test/store", async () => {
    calls++;
    return { private: false, visibility: "public" };
  });
  await assert.rejects(api.put(empty()));
  assert.equal(calls, 1);
});
test("persist, restore, conflict and recover without loss", async () => {
  const mk = () => fs.mkdtempSync(path.join(os.tmpdir(), "atlas-check-"));
  let rev = 0,
    remote = null;
  const repo = {
    read: async () => ({ sha: rev ? String(rev) : null, db: remote }),
    put: async (db, sha) => {
      assert.equal(sha, rev ? String(rev) : null);
      remote = structuredClone(db);
      return String(++rev);
    },
  };
  const a = new Store(mk(), repo);
  a.archive(capture, a.state.rev);
  await a.sync();
  const b = new Store(mk(), repo);
  await b.sync();
  assert.deepEqual(b.state.db, a.state.db);
  a.replace(empty(), a.state.rev);
  await a.sync();
  const prev = b.state.rev;
  b.replace(b.state.db, prev);
  assert.throws(() => b.replace(b.state.db, prev));
  await b.sync();
  assert.equal(b.conflict, true);
  assert.equal(b.state.db.accounts.length, 1);
  await b.sync(true);
  assert.equal(b.state.db.accounts.length, 0);
  assert.ok(fs.readdirSync(b.dir).some((file) => file.startsWith("conflict-")));
});
test("rolling snapshots preserve manual review and cap the current index at twelve", () => {
  let db = empty();
  for (let i = 0; i < 14; i++)
    db = mergeCapture(db, { ...capture, followers: i });
  assert.equal(db.accounts[0].scans.length, 12);
  assert.equal(db.accounts[0].scans[0].followers, 13);
  assert.equal(db.accounts[0].posts.length, 4);
});

import {
  materialize,
  trusted,
  indexProfile,
  fromDisk,
} from "../server/profile.js";
import { findMedia } from "../server/media.js";
import { snapshot } from "../src/model.js";
const embedded = {
  user: {
    uniqueId: h,
    id: capture.uid,
    nickname: "Example",
    avatarThumbUrl: "https://img.tiktokcdn.com/test.jpg?token=private",
    signature: "First\nSecond",
    followingCount: 0,
  },
  posts: capture.samples.map((x) => ({
    id: x.id,
    desc: x.caption,
    playCount: x.views,
    coverUrl: "https://img.tiktokcdn.com/thumb.webp?token=private",
  })),
};
test("retain profile evidence without temporary media URLs in the cloud or bio in public shares", () => {
  const v = materialize(embedded);
  const store = new Store(
    fs.mkdtempSync(path.join(os.tmpdir(), "atlas-profile-")),
  );
  store.archive(capture, store.state.rev, v.data);
  const db = store.state.db,
    a = db.accounts[0];
  assert.equal(a.profile.following, 0);
  assert.equal(a.profile.bio, "First\nSecond");
  assert.equal(a.profile.items.length, 4);
  assert.equal(JSON.stringify(db).includes("token=private"), false);
  assert.equal(JSON.stringify(snapshot(a)).includes("First"), false);
  assert.equal(findMedia(db, h, capture.samples[0].id), a);
  assert.equal(findMedia(db, h, "1000000000000000000"), null);
  assert.equal(findMedia(db, "other", "avatar"), null);
  assert.throws(() =>
    materialize({
      ...embedded,
      user: { ...embedded.user, privateAccount: true },
    }),
  );
  assert.throws(() =>
    materialize(embedded, { user: { ...embedded.user, id: "12" } }),
  );
  assert.throws(() =>
    store.archive(capture, store.state.rev, { ...v.data, uid: "1234" }),
  );
});
test("profile-only updates do not manufacture analysis, lose samples or cross account boundaries", () => {
  const store = new Store(
    fs.mkdtempSync(path.join(os.tmpdir(), "atlas-media-")),
  );
  const v = materialize(embedded);
  indexProfile(store.dir, v);
  const profile = indexProfile(
    store.dir,
    materialize({ ...embedded, posts: [] }),
  ).data;
  assert.equal(profile.itemsStamp, v.data.stamp);
  assert.equal(fromDisk(store.dir, h).data.items.length, 4);
  assert.throws(() =>
    indexProfile(store.dir, { ...v, data: { ...v.data, uid: "5" } }),
  );
  store.saveProfile(profile, store.state.rev);
  assert.equal(store.state.db.accounts[0].scans.length, 0);
  store.archive(capture, store.state.rev, v.data);
  store.saveProfile(profile, store.state.rev);
  assert.equal(store.state.db.accounts[0].scans.length, 1);
  assert.equal(store.state.db.accounts[0].posts.length, 4);
});
test("allow only HTTPS media host names at valid domain boundaries", () => {
  assert.equal(
    trusted("https://p.tiktokcdn.com/a"),
    "https://p.tiktokcdn.com/a",
  );
  for (const u of [
    "https://p.tiktokcdn.com.invalid/a",
    "https://127.0.0.1/",
    "https://user@tiktok.com",
    "http://tiktok.com/",
    "https://tiktok.com:9000/path",
  ])
    assert.equal(trusted(u), "");
});
