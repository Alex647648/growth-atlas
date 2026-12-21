// Cache public profile assets while the app runs. Apply from disk with the local service stopped.
import fs from "node:fs";
import { loadView, cacheView, fromDisk, imageFile } from "../server/profile.js";
import { Store } from "../server/store.js";
import { Profile } from "../src/model.js";
import { details } from "../server/media.js";
const dir = "private";
const { db, rev } = JSON.parse(fs.readFileSync(dir + "/workspace.json"));
const apply = process.argv.includes("--apply");
if (apply) {
  const response = await fetch("http://127.0.0.1:46197/health", {
    signal: AbortSignal.timeout(2000),
  }).catch((e) => {
    if (e.cause?.code !== "ECONNREFUSED") throw e;
  });
  if (response) throw Error("请先关闭本机服务，再写入主页快照。");
}
let total = 0,
  avatars = 0,
  profiles = 0,
  archived = 0;
for (const a of db.accounts) {
  if (a.platform.toLowerCase() !== "tiktok") continue;
  const h = a.handle.toLowerCase().replace(/^@/, "");
  const uid = a.scans?.[0]?.uid || a.profile?.uid;
  try {
    const prior = fromDisk(dir, h);
    if (apply) {
      if (!prior || (uid && uid !== prior.data.uid) || prior.data.handle !== h)
        continue;
      if (a.profile && a.profile.stamp > prior.data.stamp) continue;
      const records = new Map((a.profile?.archive || []).map((x) => [x.id, x]));
      for (const p of a.posts) {
        const id = p.url.match(
          /\/(?:video|photo)\/(\d{10,25})\/?(?:[?#]|$)/,
        )?.[1];
        if (!id) continue;
        const filename = dir + "/media/" + h + "/" + id + ".json";
        if (!fs.existsSync(filename)) continue;
        const row = JSON.parse(fs.readFileSync(filename));
        if (row.detail && row.id === id && row.authorUid === prior.data.uid)
          records.set(id, row);
      }
      const archive = [...records.values()]
        .sort((a, b) => b.observed.localeCompare(a.observed))
        .slice(0, 500);
      a.profile = Profile.parse({ ...prior.data, archive });
      archived += archive.length;
      profiles++;
      continue;
    }
    const view =
      !process.argv.includes("--refresh") &&
      prior?.data.items.length &&
      Date.now() - Date.parse(prior.data.stamp) < 3600000
        ? prior
        : await loadView(dir, h, uid);
    if (uid && view.data.uid !== uid) throw Error("账号归属变化");
    profiles++;
    const result = await cacheView(dir, view);
    total += result.num;
    avatars += Number(result.avatar);
    console.log(h, result.avatar, result.num, view.data.items.length);
    if (process.argv.includes("--history")) {
      for (const p of a.posts) {
        const id = p.url.match(
          /\/(?:video|photo)\/(\d{10,25})\/?(?:[?#]|$)/,
        )?.[1];
        if (
          !id ||
          view.media.items[id] ||
          fs.existsSync(dir + "/media/" + h + "/" + id + ".json")
        )
          continue;
        try {
          const r = await details(h, id, view.data.uid);
          await imageFile(dir, h, id, r.covers);
          fs.writeFileSync(
            dir + "/media/" + h + "/" + id + ".json",
            JSON.stringify({
              ...r.row,
              authorUid: view.data.uid,
              observed: new Date().toISOString(),
            }),
            { mode: 0o600 },
          );
        } catch {
          console.log(h, id, "原帖详情暂不可用");
        }
      }
    }
  } catch (e) {
    if (apply) throw e;
    console.log(h, e.message);
  }
  await new Promise((r) => setTimeout(r, 1500));
}
if (apply) {
  const store = new Store(dir);
  store.replace(db, rev);
  console.log({ profiles, archived });
} else console.log({ profiles, avatars, total });
