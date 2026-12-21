import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { Workspace, questions } from "../src/model.js";
import { analysis } from "../src/automatic.js";
import { fromDisk } from "../server/profile.js";

const state = JSON.parse(fs.readFileSync("private/workspace.json"));
const db = Workspace.parse(state.db);
if (state.dirty || db.mode !== "local") throw Error("请先确认私有档案已同步");
const out = "private/online";
fs.mkdirSync(out, { recursive: true, mode: 0o700 });
const write = (n, v) =>
  fs.writeFileSync(out + "/" + n + ".json", JSON.stringify(v), { mode: 0o600 });
let count = 0;
const cards = [];
for (const a of db.accounts) {
  const p = a.profile;
  if (!p || !/^\d+$/.test(p.uid) || !/^\w[.\w-]*$/.test(p.handle)) continue;
  const disk = fromDisk("private", p.handle);
  if (disk && disk.data.uid !== p.uid) throw Error("头像归属已变化");
  function jpeg(id, width) {
    if (!disk || !/^\d{10,25}$|^avatar$/.test(id)) return "";
    const file = "private/media/" + p.handle + "/" + id + ".img";
    if (!fs.existsSync(file)) return "";
    const buf = execFileSync("ffmpeg", [
      "-v",
      "error",
      "-i",
      file,
      "-frames:v",
      "1",
      "-vf",
      "scale=min(" + width + "\\,iw):-2",
      "-q:v",
      width > 160 ? "5" : "7",
      "-f",
      "image2pipe",
      "-vcodec",
      "mjpeg",
      "pipe:1",
    ]);
    return "data:image/jpeg;base64," + buf.toString("base64");
  }
  const rows = new Map();
  for (const x of a.posts) {
    const id = x.url.match(/\/(?:video|photo)\/(\d{10,25})/)?.[1];
    if (id)
      rows.set(id, { id, photo: x.url.includes("/photo/"), views: x.views });
  }
  for (const x of [
    ...(p.archive || []),
    ...a.scans
      .slice()
      .reverse()
      .flatMap((s) => s.samples),
  ])
    rows.set(x.id, x);
  function clean(x) {
    const {
      id,
      caption = "",
      views,
      photo = false,
      seconds,
      likes,
      comments,
      shares,
      saves,
      published = "",
      region = "",
      ad = false,
      detail = false,
      sku = "",
    } = x;
    return {
      id,
      caption,
      views,
      photo,
      seconds,
      likes,
      comments,
      shares,
      saves,
      published,
      region,
      ad,
      detail,
      sku,
    };
  }
  const main = p.items.map((x) => {
    const y = rows.get(x.id);
    rows.delete(x.id);
    return {
      ...clean({ ...y, ...x, views: x.views ?? y?.views }),
      featured: true,
    };
  });
  const clips = [...main, ...[...rows.values()].map(clean)].filter((x) =>
    /^\d{10,25}$/.test(x.id),
  );
  const samples = main.length ? main : clips;
  if (!samples.length) continue;
  const stat = analysis({ ...p, samples, stamp: p.itemsStamp || p.stamp });
  const {
    uid,
    handle,
    name,
    bio,
    verified,
    followers,
    following,
    likes,
    published,
    link,
    stamp,
  } = p;
  const avatar = jpeg("avatar", 132);
  const card = {
    uid,
    handle,
    name,
    bio,
    verified,
    followers,
    following,
    likes,
    published,
    link,
    stamp,
    niche: a.niche,
    area: a.area,
    avatar,
    total: clips.length,
    mid: stat.mid,
    thumbs: clips
      .slice(0, 3)
      .map((x) => ({ pic: jpeg(x.id, 136), views: x.views })),
  };
  const entry = {
    uid,
    avatar: jpeg("avatar", 460),
    itemsStamp: p.itemsStamp || stamp,
    clips: clips.map((x) => ({ ...x, pic: jpeg(x.id, 384) })),
    report: {
      n: samples.length,
      mid: stat.mid,
      trim: stat.trim,
      top: stat.concentration,
      source: main.length ? "公开主页选样，可能含置顶" : "历史归档原帖",
      sections: stat.sections.filter(([t]) => t !== "复查变化"),
    },
    privateReview: {
      notes: Object.entries(a.notes)
        .filter(([k, v]) => v && questions[k])
        .map(([k, v]) => [questions[k], v]),
      routes: a.routes.map(({ type, status, path }) => ({
        type,
        status,
        path,
      })),
      evidence: a.evidence.map(({ kind, topic, note }) => ({
        kind,
        topic,
        note,
      })),
      captures: a.scans.map((s, i) => ({
        stamp: s.stamp,
        sections: analysis(s, a.scans[i + 1]).sections,
      })),
    },
  };
  count += entry.clips.filter((x) => x.pic).length;
  const key = createHash("sha256").update(JSON.stringify(entry)).digest("hex");
  cards.push({ ...card, key });
  write(key, entry);
  console.log(cards.length, clips.length, key.slice(0, 6));
}
if (!cards.length || new Set(cards.map((x) => x.uid)).size !== cards.length)
  throw Error("请复核账号编号");
write("board", { stamp: state.syncedAt, cards });
console.log("accounts", cards.length, "covers", count);
