import { createHash } from "node:crypto";
import sharp from "sharp";
import {
  resolveAccount,
  parseEmbed,
  download,
  n,
  clean,
  bioUrl,
  check,
  itemRow,
} from "../lib/tiktok.js";

const allowed = (url) => {
  try {
    const u = new URL(url);
    return u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      !u.port &&
      /\.(?:tiktokcdn(?:-us|-eu)?|tiktokv(?:-us|-eu)?|tiktok|tikwm|muscdn|ibytedtos|byteoversea)\.com$/.test(
        u.hostname,
      )
      ? u.href
      : "";
  } catch {
    return "";
  }
};
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
const safeError = (msg) => Object.assign(Error(msg), { public: true });
const compressed = async (buf, width) => {
  const raw = await sharp(buf, { limitInputPixels: 20000000 })
    .rotate()
    .resize({ width, withoutEnlargement: true })
    .jpeg({ quality: 73 })
    .toBuffer();
  return raw.length < 225000
    ? "data:image/jpeg;base64," + raw.toString("base64")
    : "";
};
async function image(urls, isAvatar = false, mini = false) {
  for (const url of [...new Set(urls.map(allowed).filter(Boolean))].slice(
    0,
    2,
  )) {
    try {
      const r = await fetch(url, {
        redirect: "error",
        signal: AbortSignal.timeout(5000),
      });
      if (
        !r.ok ||
        !r.headers.get("content-type")?.startsWith("image/") ||
        Number(r.headers.get("content-length")) > 4500000
      ) {
        await r.body?.cancel();
        continue;
      }
      const chunks = [];
      let size = 0;
      for await (const b of r.body) {
        if ((size += b.length) > 4500000) throw Error();
        chunks.push(b);
      }
      const buf = Buffer.concat(chunks);
      return {
        pic: await compressed(buf, isAvatar ? 430 : 360),
        tiny: isAvatar || mini ? await compressed(buf, 124) : "",
      };
    } catch {}
  }
  return { pic: "", tiny: "" };
}
async function runPool(list, fn) {
  let i = 0;
  const results = [];
  async function next() {
    while (i < list.length) {
      const ix = i++;
      results[ix] = await fn(list[ix], ix);
    }
  }
  await Promise.all([next(), next(), next(), next()]);
  return results;
}
async function json(url, ms) {
  const obj = JSON.parse(await download(url, ms));
  if (obj.code !== 0 || !obj.data) throw Error("unavailable");
  return obj.data;
}
const postUrl = (h, id) =>
  "https://www.tikwm.com/api/?url=" +
  encodeURIComponent("https://www.tiktok.com/@" + h + "/video/" + id);
const safeId = (v) => typeof v === "string" && /^\d{10,25}$/.test(v);
function parseProfile(html, h) {
  const raw = html.match(
    /<script[^>]+id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/,
  )?.[1];
  if (!raw) return;
  const info =
    JSON.parse(raw).__DEFAULT_SCOPE__?.["webapp.user-detail"]?.userInfo;
  if (!info?.user) return;
  check(info.user, h);
  return info;
}
export async function capture(input) {
  const start = Date.now();
  let target;
  try {
    target = await resolveAccount(input.link);
  } catch {
    throw safeError("无法确认 TikTok 链接，请检查主页地址或改用完整主页链接。");
  }
  const { handle: h, item } = target;
  if (!h || /^\.+$/.test(h)) throw safeError("无效账号");
  const home = "https://www.tiktok.com/@" + h;
  const [embed, info, web] = await Promise.allSettled([
    download("https://www.tiktok.com/embed/@" + h, 7500).then((s) =>
      parseEmbed(s, h),
    ),
    json(
      "https://www.tikwm.com/api/user/info/?unique_id=" + encodeURIComponent(h),
      7500,
    ),
    download(home, 7500).then((s) => parseProfile(s, h)),
  ]);
  for (const r of [embed, web])
    if (r.reason?.message === "账号不可公开采集")
      throw safeError("账号不可公开采集");
  if (!embed.value?.posts?.length && info.value?.user) {
    try {
      await delay(900);
      const retry = parseEmbed(
        await download("https://www.tiktok.com/embed/@" + h, 5000),
        h,
      );
      if (retry.posts.length) embed.value = retry;
    } catch (e) {
      if (e.message === "账号不可公开采集") throw safeError(e.message);
    }
  }
  const u = embed.value?.user || web.value?.user || info.value?.user;
  if (!u || !/^\d{1,25}$/.test(u.id))
    throw safeError(
      "暂未读到公开主页，可能受地区、访问状态或来源限额影响。请稍后重试。",
    );
  for (const user of [u, web.value?.user, info.value?.user].filter(Boolean)) {
    try {
      check(user, h);
    } catch {
      throw safeError("账号身份或公开状态未通过核验");
    }
    if (String(u.id) !== String(user.id))
      throw safeError("来源之间账号编号不一致");
  }
  const uid = String(u.id),
    other = web.value?.user || info.value?.user;
  const stats = web.value?.stats || info.value?.stats;
  const avatarPromise = image(
    [
      other?.avatarMedium,
      u.avatarThumbUrl,
      other?.avatarThumb,
      info.value?.user?.avatarMedium,
    ],
    true,
  );
  let source = "TikTok 公开主页选样",
    raw = embed.value?.posts || [];
  const batch = new Map(raw.map((p) => [p.id, p]));
  const details = new Map();
  // A single recent-feed lookup can cover most of the homepage.
  if (info.value || raw.length) {
    try {
      await delay(1100);
      const feed = await json(
        "https://www.tikwm.com/api/user/posts?unique_id=" + h + "&count=30",
        5500,
      );
      for (const d of (feed.videos || []).slice(0, 30)) {
        if (!safeId(d.video_id || d.id) || d.privateItem || d.private_item)
          continue;
        const id = d.video_id || d.id;
        const data = { ...d, id };
        if (!itemRow({ id }, data, u).detail) continue;
        details.set(id, data);
        if (raw.length && !batch.has(id) && id !== item) continue;
        if (!batch.has(id) && batch.size < 10) batch.set(id, { id });
      }
      if (!raw.length && batch.size) source = "公开作品索引";
    } catch {}
  }
  if (!batch.size) {
    source = "原帖复核";
    if (!item && Array.isArray(input.archived)) {
      for (const id of input.archived.filter(safeId).slice(0, 3))
        batch.set(id, { id });
    }
  }
  if (item && !batch.has(item)) batch.set(item, { id: item });
  let misses = 0,
    last = 0;
  const rows = [];
  const cached = new Set(
    Array.isArray(input.known) ? input.known.filter(safeId).slice(0, 500) : [],
  );
  let attempts = 0;
  for (const p of batch.values()) {
    let d = details.get(p.id);
    if (
      !d &&
      (attempts < (cached.size ? 3 : 10) || item === p.id) &&
      (misses < 2 || item === p.id) &&
      Date.now() - start < 20000 &&
      (info.value || !raw.length || item === p.id)
    ) {
      try {
        await delay(Math.max(0, 1100 - (Date.now() - last)));
        last = Date.now();
        attempts++;
        const v = await json(postUrl(h, p.id), 4500);
        if (v.privateItem || v.private_item || !itemRow(p, v, u).detail)
          throw Error();
        d = v;
      } catch {
        misses++;
      }
    }
    const row = itemRow(p, d, u);
    if (row.detail || row.views !== null)
      rows.push({
        row,
        urls: [
          p.coverUrl,
          d?.cover,
          d?.origin_cover,
          d?.images?.[0],
          p.originCoverUrl,
        ],
      });
  }
  if (!rows.length)
    throw safeError(
      "已识别主页，但尚未取得可核验的公开作品。请尝试该账号的公开视频链接。原档案已保留。",
    );
  const avatar = await avatarPromise;
  const tinyIds = new Set(
    Array.isArray(input.tinyIds)
      ? input.tinyIds.filter(safeId).slice(0, 3)
      : [],
  );
  const samples = await runPool(rows, async ({ row, urls }, i) => ({
    ...row,
    ...((!cached.has(row.id) || (i < 3 && !tinyIds.has(row.id))) &&
    Date.now() - start < 43000
      ? await image(urls, false, i < 3)
      : { pic: "", tiny: "" }),
  }));
  // Supplemental observations never displace the profile sample.
  const extra = [];
  if (Number.isFinite(Date.parse(input.since))) {
    const archived = new Set(
      Array.isArray(input.archived)
        ? input.archived.filter(safeId).slice(0, 500)
        : [],
    );
    let fetched = 0;
    for (const [id, d] of details) {
      if (batch.has(id) || extra.length >= 20) continue;
      const row = itemRow({ id }, d, u);
      if (
        !row.detail ||
        row.views == null ||
        (!archived.has(id) &&
          !(Date.parse(row.published) > Date.parse(input.since)))
      )
        continue;
      const pic =
        !cached.has(id) && fetched++ < 3 && Date.now() - start < 32000
          ? (await image([d.cover, d.origin_cover, d.images?.[0]])).pic
          : "";
      extra.push({ ...row, pic });
    }
  }
  const warnings = [];
  if (source === "原帖复核")
    warnings.push(
      "主页未返回作品，仅对已知原帖进行复核，无法判断本轮是否发布新作。",
    );
  if (samples.some((x) => !x.detail))
    warnings.push("部分互动、发布时间和商品信息未返回，分析仅使用可核实字段。");
  if (!avatar.pic || samples.some((x) => !x.pic && !cached.has(x.id)))
    warnings.push("部分图片未返回，优先沿用同一账号或作品的原有图片。");
  if (!info.value && !web.value) warnings.push("待复核简介外链及作品总量。");
  if (item && !samples.some((x) => x.id === item))
    warnings.push("指定作品未能核验，仅保存同一账号的公开选样。");
  const profile = {
    handle: h,
    uid,
    name: clean(u.nickname, 150) || h,
    bio: String(u.signature || other?.signature || "").slice(0, 1000),
    link: bioUrl(other?.bioLink?.link || info.value?.user?.bioLink?.link),
    verified: u.verified === true,
    followers: n(u.followerCount) ?? n(stats?.followerCount),
    following: n(u.followingCount) ?? n(stats?.followingCount),
    likes: n(u.heartCount) ?? n(stats?.heartCount),
    published: n(stats?.videoCount),
    stamp: new Date().toISOString(),
  };
  return { profile, avatar, samples, source, warnings, extra };
}
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Robots-Tag", "noindex");
  if (
    req.method !== "POST" ||
    !process.env.COLLECTOR_DIGEST ||
    createHash("sha256")
      .update(String(req.headers["x-atlas-key"] || ""))
      .digest("hex") !== process.env.COLLECTOR_DIGEST
  )
    return res.status(403).json({ error: "Denied" });
  try {
    const input = req.body;
    if (!input || typeof input.link !== "string" || input.link.length > 2048)
      return res.status(400).json({ error: "请检查账号链接" });
    if (input.play === true) {
      const { item, handle } = await resolveAccount(input.link);
      if (!item || !handle) return res.status(400).json({});
      const d = await json(postUrl(handle, item), 5500);
      if (
        d.privateItem ||
        d.private_item ||
        d.id !== item ||
        d.author?.unique_id?.toLowerCase() !== handle ||
        !d.author?.id
      )
        return res.status(404).json({});
      return res.status(200).json({
        id: item,
        uid: String(d.author.id),
        src: allowed(d.wmplay) || allowed(d.play),
        photos: (d.images || []).slice(0, 40).map(allowed).filter(Boolean),
        music: clean(d.music_info?.title, 180),
      });
    }
    const value = await capture(input);
    const payload = JSON.stringify(value);
    if (Buffer.byteLength(payload) > 4250000)
      throw safeError("作品图片过大，请稍后重试");
    return res.status(200).json(value);
  } catch (e) {
    return res
      .status(422)
      .json({ error: e.public ? e.message : "公开资料读取失败，请稍后重试。" });
  }
}
