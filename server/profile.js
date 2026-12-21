import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { parseEmbed } from "./tiktok.js";
export const keyOK = (s) => /^[a-zA-Z0-9_][a-zA-Z0-9._-]{0,99}$/.test(s);
const files = (dir, handle) => {
  if (!keyOK(handle)) throw Error("无效的账号标识");
  const folder = path.join(dir, "media", handle.toLowerCase());
  fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
  return folder;
};
function write(file, data) {
  const tmp = file + "." + randomUUID();
  fs.writeFileSync(tmp, data, { mode: 0o600 });
  fs.renameSync(tmp, file);
}
export function trusted(value) {
  try {
    const u = new URL(value);
    if (u.protocol !== "https:" || u.port || u.username || u.password)
      return "";
    return [
      "tiktokcdn.com",
      "tiktokcdn-us.com",
      "tiktokcdn-eu.com",
      "tiktokv.com",
      "tiktokv-us.com",
      "tiktokv-eu.com",
      "tiktok.com",
      "tikwm.com",
      "byteoversea.com",
      "ibytedtos.com",
      "muscdn.com",
    ].some((x) => u.hostname === x || u.hostname.endsWith("." + x))
      ? u.href
      : "";
  } catch {
    return "";
  }
}
export async function asset(url, options = {}, depth = 0) {
  const target = trusted(url);
  if (!target || depth > 3) throw Error("媒体来源不支持");
  const r = await fetch(target, {
    redirect: "manual",
    signal: AbortSignal.timeout(18000),
    ...options,
  });
  if (r.status >= 300 && r.status < 400) {
    await r.body?.cancel();
    return asset(
      new URL(r.headers.get("location"), target).href,
      options,
      depth + 1,
    );
  }
  if (!r.ok) {
    await r.body?.cancel();
    throw Error("媒体暂时无法读取 " + r.status);
  }
  return r;
}
const clean = (s, n = 1000) =>
  String(s || "")
    .trim()
    .slice(0, n);
const count = (v) => (Number.isSafeInteger(v) && v >= 0 ? v : null);
export function materialize(embed, info) {
  const user = embed?.user || info?.user,
    h = user?.uniqueId?.toLowerCase();
  if (
    !h ||
    !keyOK(h) ||
    !/^\d+$/.test(user.id) ||
    user.privateAccount ||
    user.isUnderAge18 ||
    info?.user?.privateAccount ||
    info?.user?.isUnderAge18
  )
    throw Error("无法确认公开账号");
  const profile = info?.user;
  if (
    profile &&
    (String(profile.id) !== String(user.id) ||
      profile.uniqueId.toLowerCase() !== h)
  )
    throw Error("账号归属不一致");
  let link = "";
  try {
    let raw = profile.bioLink.link;
    if (raw) {
      const u = new URL(/^https?:/i.test(raw) ? raw : "https://" + raw);
      if (
        ["https:", "http:"].includes(u.protocol) &&
        !u.username &&
        !u.password
      )
        link = (u.origin + u.pathname).slice(0, 1500);
    }
  } catch {}
  const media = {
    avatar: [
      profile?.avatarMedium,
      user.avatarThumbUrl,
      profile?.avatarThumb,
      profile?.avatarLarger,
    ]
      .map(trusted)
      .filter(Boolean),
    items: {},
  };
  const items = (embed?.posts || []).map((p) => {
    media.items[p.id] = {
      covers: [p.coverUrl, p.originCoverUrl].map(trusted).filter(Boolean),
      play: trusted(p.playAddr),
    };
    return {
      id: p.id,
      caption: clean(p.desc),
      views: count(p.playCount),
      width: count(p.width),
      height: count(p.height),
    };
  });
  const data = {
    handle: h,
    uid: String(user.id),
    name: clean(user.nickname, 150) || h,
    bio: clean(user.signature || profile?.signature),
    verified: user.verified === true,
    followers: count(user.followerCount ?? info?.stats?.followerCount),
    following: count(user.followingCount ?? info?.stats?.followingCount),
    likes: count(user.heartCount ?? info?.stats?.heartCount),
    published: count(info?.stats?.videoCount),
    link,
    items,
    stamp: new Date().toISOString(),
  };
  return { data, media };
}
export function fromDisk(dir, h) {
  try {
    return JSON.parse(
      fs.readFileSync(path.join(files(dir, h), "index.json"), "utf8"),
    );
  } catch {
    return null;
  }
}
export function indexProfile(dir, view) {
  const { data } = view;
  const prior = fromDisk(dir, data.handle);
  if (prior && prior.data.uid !== data.uid)
    throw Error("账号可能已更名，暂停更新");
  if (prior) {
    if (!data.items.length && prior.data.items.length) {
      data.items = prior.data.items;
      view.media.items = prior.media.items;
      data.itemsStamp = prior.data.itemsStamp || prior.data.stamp;
    }
    if (data.published === null) data.published = prior.data.published;
  }
  write(path.join(files(dir, data.handle), "index.json"), JSON.stringify(view));
  return view;
}
const pending = new Map();
export async function once(key, task) {
  if (!pending.has(key))
    pending.set(
      key,
      Promise.resolve()
        .then(task)
        .finally(() => pending.delete(key)),
    );
  return pending.get(key);
}
export function loadView(dir, h, uid, includeIndex = true) {
  return once(["view", dir, h, uid].join("/"), async () => {
    if (!keyOK(h)) throw Error("账号格式错误");
    const get = async (url) => {
      const r = await fetch(url, {
        redirect: "error",
        signal: AbortSignal.timeout(14000),
      });
      if (!r.ok) throw Error("主页暂不可用");
      return r.text();
    };
    const [official, aux] = await Promise.allSettled([
      get("https://www.tiktok.com/embed/@" + h).then((html) =>
        parseEmbed(html, h),
      ),
      includeIndex
        ? get(
            "https://www.tikwm.com/api/user/info/?unique_id=" +
              encodeURIComponent(h),
          ).then((s) => JSON.parse(s).data)
        : null,
    ]);
    if (official.reason?.message === "账号不可公开采集") throw official.reason;
    const view = materialize(official.value, aux.value);
    if (view.data.handle !== h || (uid && view.data.uid !== uid))
      throw Error("账号归属变化");
    return indexProfile(dir, view);
  });
}
const kind = (buf) =>
  buf[0] === 255 && buf[1] === 216
    ? "image/jpeg"
    : buf.readUInt32BE(0) === 0x89504e47
      ? "image/png"
      : buf.toString("ascii", 8, 12) === "WEBP"
        ? "image/webp"
        : buf.toString("ascii", 4, 12).startsWith("ftypavif")
          ? "image/avif"
          : "";
export async function imageFile(dir, h, key, urls = [], fresh = false) {
  if (!keyOK(key)) throw Error("媒体编号无效");
  const file = path.join(files(dir, h), key + ".img");
  return once(file, async () => {
    const cached = () => {
      const buf = fs.readFileSync(file);
      return { buf, type: kind(buf) };
    };
    if (!fresh && fs.existsSync(file)) return cached();
    for (const url of urls) {
      if (!trusted(url)) continue;
      try {
        const r = await asset(url);
        if (
          !r.headers.get("content-type")?.startsWith("image/") ||
          Number(r.headers.get("content-length")) > 4000000
        ) {
          await r.body.cancel();
          continue;
        }
        let size = 0,
          chunks = [];
        for await (const chunk of r.body) {
          size += chunk.length;
          if (size > 4000000) throw Error("图片过大");
          chunks.push(chunk);
        }
        const buf = Buffer.concat(chunks);
        if (buf.length < 100 || !kind(buf)) continue;
        write(file, buf);
        return { buf, type: kind(buf) };
      } catch {}
    }
    if (fs.existsSync(file)) return cached();
    return null;
  });
}
export async function cacheView(dir, view, limit = 3) {
  const { data, media } = view;
  let avatar = await imageFile(dir, data.handle, "avatar", media.avatar, true);
  let rows = Object.entries(media.items),
    num = 0;
  for (let i = 0; i < rows.length; i += limit)
    await Promise.all(
      rows.slice(i, i + limit).map(async ([id, item]) => {
        if (await imageFile(dir, data.handle, id, item.covers)) num++;
      }),
    );
  return { avatar: !!avatar, num };
}
