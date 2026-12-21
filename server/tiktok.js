// Never pass a supplied URL to a general-purpose proxy. Only fixed HTTPS hosts.
const domains = new Set([
  "vm.tiktok.com",
  "vt.tiktok.com",
  "www.tiktok.com",
  "m.tiktok.com",
  "tiktok.com",
]);
const handlePattern = /^[A-Za-z0-9._]{1,64}$/;
const shortPath = /^\/(?:t\/)?[A-Za-z0-9_-]{4,100}\/?$/;
export function parseInput(value) {
  let u;
  try {
    u = new URL(value.trim());
  } catch {
    throw Error("请粘贴完整的 TikTok 主页或分享链接");
  }
  if (
    u.protocol !== "https:" ||
    !domains.has(u.hostname) ||
    u.port ||
    u.username ||
    u.password
  )
    throw Error("仅支持 TikTok 官方 HTTPS 链接");
  const m = u.pathname.match(
    /^\/@([a-zA-Z0-9._]{1,64})(?:\/(?:video|photo)\/(\d{10,25}))?\/?$/,
  );
  if (m && handlePattern.test(m[1]))
    return { handle: m[1].toLowerCase(), item: m[2] };
  if (
    shortPath.test(u.pathname) &&
    (["vm.tiktok.com", "vt.tiktok.com"].includes(u.hostname) ||
      u.pathname.startsWith("/t/"))
  )
    return { short: u.origin + u.pathname };
  throw Error("该链接未指向账号，请尝试 @用户名 的主页链接");
}
async function download(url, timeout = 9500) {
  const response = await fetch(url, {
    redirect: "error",
    signal: AbortSignal.timeout(timeout),
    headers: { accept: "application/json,text/html" },
  });
  if (!response.ok) throw Error("公开来源暂不可用");
  let body = "",
    length = 0;
  const decoder = new TextDecoder();
  for await (const data of response.body) {
    length += data.length;
    if (length > 3500000) throw Error("响应过大");
    body += decoder.decode(data, { stream: true });
  }
  return body + decoder.decode();
}
export async function resolveAccount(input, get = fetch) {
  let info = parseInput(input);
  for (let i = 0; info.short && i < 4; i++) {
    const res = await get(info.short, {
      redirect: "manual",
      signal: AbortSignal.timeout(9500),
    });
    await res.body?.cancel();
    const target = res.headers.get("location");
    if (!target) throw Error("短链未返回账号，可能已过期，请用主页链接");
    info = parseInput(new URL(target, info.short).href);
  }
  if (!info.handle) throw Error("无法确认账号，已停止跳转");
  return info;
}
const n = (x) =>
  x !== null && x !== "" && Number.isSafeInteger(+x) && +x >= 0 ? +x : null;
const clean = (x, len = 500) =>
  String(x || "")
    .replace(/[\x00-\x1f]/g, " ")
    .trim()
    .slice(0, len);
function check(user, h) {
  if (!user || user.uniqueId?.toLowerCase() !== h || !user.id)
    throw Error("未能确认公开账号身份");
  if (user.privateAccount || user.isUnderAge18) throw Error("账号不可公开采集");
}
export function parseEmbed(html, handle) {
  const raw = html.match(
    /<script[^>]+id="__FRONTITY_CONNECT_STATE__"[^>]*>([\s\S]*?)<\/script>/,
  )?.[1];
  if (!raw) throw Error("嵌入页未提供作品");
  const block = Object.values(JSON.parse(raw).source.data).find(
    (x) => x.userInfo,
  );
  check(block?.userInfo, handle);
  return {
    user: block.userInfo,
    posts: (block.videoList || [])
      .filter(
        (p) =>
          !p.privateItem &&
          p.authorUniqueId?.toLowerCase() === handle &&
          /^\d{10,25}$/.test(p.id),
      )
      .slice(0, 10),
  };
}
function bioUrl(v) {
  if (!v) return "";
  try {
    const u = new URL(/^https?:\/\//i.test(v) ? v : "https://" + v);
    if (
      !/^https?:$/.test(u.protocol) ||
      !u.hostname.includes(".") ||
      u.username ||
      u.password
    )
      return "";
    return (u.origin + u.pathname).slice(0, 1500);
  } catch {
    return "";
  }
}
export function products(anchors) {
  let ids = new Set();
  for (const a of anchors || [])
    if (a.component_key === "anchor_complex_shop") {
      try {
        for (const v of JSON.parse(a.extra))
          if (typeof v.id === "string" && /^\d{8,24}$/.test(v.id))
            ids.add(v.id);
      } catch {}
    }
  return [...ids].join(", ");
}
export function itemRow(p, d, user) {
  if (
    d &&
    (d.id !== p.id ||
      d.author?.unique_id?.toLowerCase() !== user.uniqueId.toLowerCase() ||
      String(d.author?.id) !== String(user.id))
  )
    d = null;
  return {
    id: p.id,
    caption: clean(d?.title || p.desc, 950),
    views: n(d?.play_count) ?? n(p.playCount),
    likes: n(d?.digg_count),
    comments: n(d?.comment_count),
    shares: n(d?.share_count),
    saves: n(d?.collect_count),
    seconds: n(d?.duration),
    published:
      d?.create_time > 0 && d.create_time < 1e10
        ? new Date(d.create_time * 1000).toISOString()
        : "",
    ad: d?.is_ad === true,
    sku: products(d?.anchors),
    photo: Boolean(d?.images?.length),
    region: clean(d?.region, 6),
    detail: Boolean(d),
  };
}
export async function collect(link, progress = () => {}, known = [], onView) {
  progress("解析 TikTok 链接");
  const { handle: h, item } = await resolveAccount(link);
  const canonical = "https://www.tiktok.com/@" + h;
  progress("读取公开主页与作品选样");
  const getJson = async (url) => {
    let response = JSON.parse(await download(url));
    if (response.code !== 0) throw Error("索引不可用");
    return response.data;
  };
  const [official, index] = await Promise.allSettled([
    download("https://www.tiktok.com/embed/@" + h).then((html) =>
      parseEmbed(html, h),
    ),
    getJson(
      "https://www.tikwm.com/api/user/info/?unique_id=" + encodeURIComponent(h),
    ),
  ]);
  const embed = official.value,
    info = index.value;
  if (official.reason?.message === "账号不可公开采集") throw official.reason;
  let user = embed?.user || info?.user;
  check(user, h);
  if (info?.user) check(info.user, h);
  if (embed && info && String(user.id) !== String(info.user.id))
    throw Error("来源账号 ID 不一致，已停止采集");
  const profile = info?.user,
    posts = embed?.posts || [],
    warnings = [];
  if (onView) {
    const { materialize } = await import("./profile.js");
    await onView(materialize(embed, info));
  }
  const pool = new Map(posts.map((p) => [p.id, p]));
  if (item && !pool.has(item)) pool.set(item, { id: item });
  if (!embed) warnings.push("TikTok 未返回公开选样，已尝试按旧档案原帖复查。");
  if (!profile) warnings.push("第三方账号索引不可用，简介外链可能缺失。");
  if (!posts.length)
    for (const p of known.find(
      (a) =>
        a.platform.toLowerCase() === "tiktok" && a.handle.toLowerCase() === h,
    )?.posts || []) {
      let id = p.url.match(/\/(?:video|photo)\/(\d{10,25})/)?.[1];
      if (p.group === "近期" && id && pool.size < 10) pool.set(id, { id });
    }
  const samples = [];
  let errors = 0,
    i = 0;
  for (const p of pool.values()) {
    progress("核验作品与商品卡 " + ++i + " / " + pool.size);
    let d;
    if (errors < 2) {
      await new Promise((r) => setTimeout(r, 1050));
      try {
        d = await getJson(
          "https://www.tikwm.com/api/?url=" +
            encodeURIComponent(canonical + "/video/" + p.id),
        );
        errors = 0;
      } catch {
        errors++;
      }
    }
    const row = itemRow(p, d, user);
    if (row.detail || row.views != null) samples.push(row);
  }
  if (!samples.length && onView) return { profileOnly: true };
  if (!samples.length)
    throw Error(
      "本次未取得可核实作品，未覆盖旧档案。请稍后重试或核查账号公开状态。",
    );
  if (samples.some((p) => !p.detail))
    warnings.push(
      "部分作品仅有主页约数和文案，缺失的互动、时长及商品卡保持未知。",
    );
  return {
    handle: h,
    uid: String(user.id),
    name: clean(user.nickname, 140) || h,
    bio: clean(user.signature),
    link: bioUrl(profile?.bioLink?.link),
    followers: n(user.followerCount) ?? n(info?.stats?.followerCount),
    likes: n(user.heartCount) ?? n(info?.stats?.heartCount),
    published: n(info?.stats?.videoCount),
    url: canonical,
    samples,
    warnings,
    origin: embed ? "TikTok 创作者嵌入页" : "原帖复查",
    stamp: new Date().toISOString(),
  };
}
