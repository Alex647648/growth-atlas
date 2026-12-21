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
export async function download(url, timeout = 9500) {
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
export const n = (x) =>
  x !== null && x !== "" && Number.isSafeInteger(+x) && +x >= 0 ? +x : null;
export const clean = (x, len = 500) =>
  String(x || "")
    .replace(/[\x00-\x1f]/g, " ")
    .trim()
    .slice(0, len);
export function check(user, h) {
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
export function bioUrl(v) {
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
