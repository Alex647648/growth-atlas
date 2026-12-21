import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import {
  asset,
  fromDisk,
  loadView,
  imageFile,
  once,
  trusted,
} from "./profile.js";
import { itemRow } from "./tiktok.js";
const clips = new Map();
let last = Promise.resolve();
function throttle() {
  const slot = last;
  last = last.then(() => new Promise((r) => setTimeout(r, 1050)));
  return slot;
}
export function findMedia(db, handle, id) {
  const a = db.accounts.find(
    (a) =>
      a.platform.toLowerCase() === "tiktok" &&
      a.handle.replace(/^@/, "").toLowerCase() === handle,
  );
  if (!a) return null;
  if (id === "avatar" && !a.profile && !a.scans.length) return null;
  if (
    id === "avatar" ||
    a.profile?.archive?.some((x) => x.id === id) ||
    a.profile?.items.some((x) => x.id === id) ||
    a.scans.some((s) => s.samples.some((p) => p.id === id)) ||
    a.posts.some((p) =>
      p.url
        .split(/[?#]/)[0]
        .replace(/\/$/, "")
        .endsWith("/" + id),
    )
  )
    return a;
  return null;
}
export function details(h, id, uid) {
  const key = [h, uid, id].join("/");
  return once("clip-" + key, async () => {
    const prior = clips.get(key);
    if (prior && prior.until > Date.now()) return prior;
    await throttle();
    const url = "https://www.tiktok.com/@" + h + "/video/" + id;
    const r = await fetch(
      "https://www.tikwm.com/api/?url=" + encodeURIComponent(url),
      { redirect: "error", signal: AbortSignal.timeout(11000) },
    );
    if (!r.ok) throw Error("作品详情暂不可用");
    const d = (await r.json()).data;
    if (!d?.author?.id) throw Error("该原帖没有可核验资料");
    const row = itemRow({ id }, d, { uniqueId: h, id: uid || d.author.id });
    if (!row.detail) throw Error("作品归属未通过核验");
    const result = {
      until: Date.now() + 8 * 60 * 1000,
      row: {
        ...row,
        music: String(d.music_info?.title || "").slice(0, 220),
        artist: String(d.music_info?.author || "").slice(0, 120),
        frames: Array.isArray(d.images) ? Math.min(40, d.images.length) : 0,
      },
      images: (d.images || []).slice(0, 40).map(trusted),
      covers: [d.cover, d.origin_cover, d.images?.[0]].map(trusted),
      video: [d.wmplay, d.play].map(trusted).filter(Boolean),
    };
    if (clips.size > 180) clips.delete(clips.keys().next().value);
    clips.set(key, result);
    return result;
  });
}
export async function serveMedia({ store, req, res, reply, secret }) {
  const path = req.url.split("?")[0];
  const m = path.match(
    /^\/media\/([a-z0-9_.-]{1,64})\/(avatar|\d{10,25})\/(picture|movie|data|frame-\d{1,2})$/,
  );
  if (!m || req.method !== "GET") return reply({}, 404);
  const [, h, id, action] = m;
  const access = req.headers["x-atlas"] === secret;
  if (
    !access &&
    (action === "data" ||
      req.headers["sec-fetch-site"] !== "same-origin" ||
      !["image", "video"].includes(req.headers["sec-fetch-dest"]))
  )
    return reply({}, 403);
  const a = findMedia(store.state.db, h, id);
  if (!a || (id === "avatar" && action !== "picture")) return reply({}, 404);
  const dir = store.dir,
    uid = a.scans[0]?.uid || a.profile?.uid;
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  try {
    let view = fromDisk(dir, h);
    if (uid && view && view.data.uid !== uid) return reply({}, 404);
    if (action === "data") return reply((await details(h, id, uid)).row);
    if (action === "picture" || action.startsWith("frame-")) {
      const frame = action.startsWith("frame-"),
        key = frame ? id + "-" + action : id;
      let image = await imageFile(dir, h, key);
      if (!image && !frame) {
        if (!view || Date.now() - Date.parse(view.data.stamp) > 3 * 3600000)
          view = await loadView(dir, h, uid).catch(() => view);
        image = await imageFile(
          dir,
          h,
          key,
          id === "avatar" ? view?.media.avatar : view?.media.items[id]?.covers,
        );
      }
      if (!image && id !== "avatar") {
        const row = await details(h, id, uid);
        image = await imageFile(
          dir,
          h,
          key,
          frame ? [row.images[Number(action.slice(6))]] : row.covers,
        );
      }
      if (!image?.type) return reply({}, 404);
      res.writeHead(200, {
        "content-type": image.type,
        "content-length": image.buf.length,
        "cache-control": "private,max-age=3600",
      });
      return res.end(image.buf);
    }
    const range = req.headers.range;
    if (range && !/^bytes=\d{1,12}-\d{0,12}$/.test(range))
      return reply({}, 416);
    const row = await details(h, id, uid).catch(() => null);
    const candidates = [
      ...new Set(
        [...(row?.video || []), view?.media.items[id]?.play].filter(Boolean),
      ),
    ];
    for (const url of candidates) {
      const video = await asset(url, {
        headers: range ? { range } : {},
        signal: AbortSignal.timeout(120000),
      }).catch(() => null);
      if (!video) continue;
      if (
        !video.headers.get("content-type")?.startsWith("video/") ||
        Number(video.headers.get("content-length")) > 180000000
      ) {
        await video.body?.cancel();
        continue;
      }
      const headers = { "accept-ranges": "bytes" };
      for (const field of ["content-range", "content-length", "content-type"])
        if (video.headers.has(field)) headers[field] = video.headers.get(field);
      res.writeHead(video.status, headers);
      await pipeline(Readable.fromWeb(video.body), res);
      return;
    }
    return reply({}, 404);
  } catch {
    if (!res.headersSent) return reply({ error: "媒体暂时不可用" }, 404);
    res.destroy();
  }
}
